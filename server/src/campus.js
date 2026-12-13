const db = require("mongoose"),
  { z } = require("zod"),
  crypto = require("crypto"),
  qr = require("qrcode");
const {
  User,
  Club,
  ClubMember: Member,
  Venue,
  Event,
  Registration: Reg,
  Feedback,
  Notification,
  NotificationGroup: Group,
  NotificationLog,
  AuditLog,
  permissions,
} = require("./models");
const { fail, requireAuth, requirePermission } = require("./middleware/access");
const env = require("./config/env"),
  { notify, sendToChannel } = require("./jobs");
const college = env.COLLEGE;
db.set("transactionAsyncLocalStorage", true);
const tx = (fn) => db.connection.transaction(fn);
const id = z.string().regex(/^[a-f0-9]{24}$/),
  text = z.string().trim().min(1).max(100),
  body = z.string().trim().min(1).max(350),
  int = z.number().int().positive().max(10000),
  date = z.iso.datetime().transform((x) => new Date(x));
const page = {
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};
const select = (query, { page: p, limit }) =>
  query.skip((p - 1) * limit).limit(limit);
const can = (u, p) =>
  u?.role === "super_admin" ||
  (u?.role === "admin" && u.permissions.includes(p));
const check = (v, m = "Access denied", n = 403) => {
  if (!v) fail(n, "RULE", m);
  return v;
};
const get = async (Model, key) =>
  check(await Model.findById(key), "Record not found", 404);
const lead = async (u, club, roles = ["leader", "co_leader"]) =>
  u?.role === "super_admin" ||
  !!(u && (await Member.exists({ user: u._id, club, role: { $in: roles } })));
const organizer = async (u, e) => check(await lead(u, e.club));
async function audit(actor, user, message, details) {
  await AuditLog.create({
    actor: actor._id,
    action: message,
    target: String(user._id),
    details,
  });
  await notify(user, "role", message, 1);
}
const token = () => crypto.randomBytes(32).toString("hex");
const eventFields = {
  title: text,
  category: text,
  description: z.string().max(3000),
  poster: z
    .string()
    .regex(/^https:\/\/res\.cloudinary\.com\//)
    .max(500)
    .optional(),
  venue: id,
  startTime: date,
  endTime: date,
  registrationDeadline: date,
  capacity: int,
  fee: z.number().min(0).max(100000).default(0),
};
async function schedule(data, ignore) {
  check(
    data.startTime < data.endTime &&
      data.registrationDeadline <= data.startTime &&
      data.startTime > new Date(),
    "Check event dates",
    400,
  );
  // Serialize scheduling on the venue so simultaneous inserts cannot both see a gap.
  const venue = await Venue.findOneAndUpdate(
    { _id: data.venue, capacity: { $gte: data.capacity } },
    { $inc: { revision: 1 } },
  );
  check(venue, "Venue missing or too small", 409);
  check(
    !(await Event.exists({
      venue: data.venue,
      ...(ignore ? { _id: { $ne: ignore } } : {}),
      status: { $in: ["pending", "approved"] },
      startTime: { $lt: data.endTime },
      endTime: { $gt: data.startTime },
    })),
    "Venue already booked",
    409,
  );
}
module.exports = (api, ok, limit) => {
  const route = (
    method,
    path,
    shape,
    handler,
    guards = [requireAuth],
    query = {},
  ) => {
    api[method](path, ...guards, async (req, res) => {
      const params = z
        .strictObject(
          Object.fromEntries(
            [...path.matchAll(/:(\w+)/g)].map((m) => [m[1], id]),
          ),
        )
        .parse(req.params);
      const data = await handler(
        req.user,
        z.strictObject(shape).parse(req.body ?? {}),
        params,
        z.strictObject(query).parse(req.query),
        res,
      );
      if (!res.headersSent) ok(res, data);
    });
  };
  const perm = (p) => [requireAuth, requirePermission(p)];
  const list = (path, Model, filter, guards, sort = { createdAt: -1 }) =>
    route(
      "get",
      path,
      {},
      (u, b, p, q) => select(Model.find(filter(u)).sort(sort), q),
      guards,
      page,
    );
  list("/clubs", Club, () => ({ college }), []);
  list("/venues", Venue, () => ({ college }), []);
  list("/users", User, () => ({ college }), perm("manage_users"));
  list("/groups", Group, () => ({ college }), perm("send_announcements"));
  list("/notifications", Notification, (u) => ({ user: u._id }));
  list("/shares", NotificationLog, () => ({}), perm("send_announcements"));
  route("get", "/unread", {}, (u) =>
    Notification.countDocuments({ user: u._id, read: false }),
  );
  route("post", "/notifications/read", {}, (u) =>
    Notification.updateMany({ user: u._id }, { $set: { read: true } }),
  );
  route(
    "patch",
    "/profile",
    {
      name: text,
      department: text.optional(),
      year: z.number().int().min(1).max(10).optional(),
      notificationPrefs: z.strictObject({
        email: z.boolean(),
        inApp: z.boolean(),
      }),
    },
    (u, b) => User.findByIdAndUpdate(u._id, b, { returnDocument: "after" }),
  );
  route(
    "post",
    "/venues",
    { name: text, location: text, capacity: int },
    (u, b) => Venue.create({ ...b, college }),
    perm("manage_venues"),
  );
  route(
    "post",
    "/groups",
    {
      name: text,
      channel: z.enum(["whatsapp", "telegram"]),
      inviteLink: z
        .string()
        .url()
        .regex(/^https:\/\/(chat\.whatsapp\.com|t\.me)\//)
        .max(500),
    },
    (u, b) => Group.create({ ...b, college, createdBy: u._id }),
    perm("send_announcements"),
  );
  route(
    "post",
    "/groups/:key/share",
    { message: body },
    async (u, b, p) => {
      const g = await get(Group, p.key);
      const url = sendToChannel(g.channel, g.name, b.message);
      await NotificationLog.create({
        ref: String(u._id),
        target: g.name,
        channel: g.channel,
        status: "queued",
      });
      return { url };
    },
    perm("send_announcements"),
  );
  route(
    "patch",
    "/users/:key",
    {
      permissions: z.array(z.enum(permissions)).max(6).optional(),
      isActive: z.boolean().optional(),
    },
    (u, b, p) =>
      tx(async () => {
        const target = await get(User, p.key);
        check(target.role !== "super_admin" && String(u._id) !== p.key);
        if (b.permissions) {
          check(u.role === "super_admin");
          target.permissions = [...new Set(b.permissions)];
          target.role = b.permissions.length ? "admin" : "member";
        }
        if (b.isActive !== undefined) {
          check(target.role === "member" || u.role === "super_admin");
          if (!b.isActive)
            check(
              !(await Member.exists({ user: p.key, role: "leader" })),
              "Transfer leadership first",
              409,
            );
          target.isActive = b.isActive;
        }
        await target.save();
        await audit(
          u,
          target,
          "Account updated: " +
            target.role +
            (target.isActive ? "" : " (disabled)"),
          b,
        );
        return target;
      }),
    perm("manage_users"),
  );
  async function byEmail(email) {
    return check(
      await User.findOne({ email, college, isActive: true }),
      "Active student not found",
      404,
    );
  }
  const email = z.string().trim().toLowerCase().email();
  route(
    "post",
    "/clubs",
    { name: text, description: body, leader: email, isTrusted: z.boolean() },
    (u, b) =>
      tx(async () => {
        const user = await byEmail(b.leader);
        const c = await Club.create({ ...b, college, createdBy: u._id });
        await Member.create({
          club: c.id,
          user: user.id,
          role: "leader",
          addedBy: u._id,
        });
        await audit(u, user, "Leader of " + c.name, { club: c.id });
        return c;
      }),
    perm("manage_clubs"),
  );
  route(
    "post",
    "/clubs/:key/transfer",
    { email },
    (u, b, p) =>
      tx(async () => {
        const c = await get(Club, p.key),
          next = await byEmail(b.email);
        const prev = await Member.findOne({ club: p.key, role: "leader" });
        check(
          prev && String(prev.user) !== next.id,
          "Select a different leader",
          409,
        );
        prev.role = "co_leader";
        await prev.save();
        await Member.findOneAndUpdate(
          { club: p.key, user: next.id },
          { role: "leader", addedBy: u._id },
          { upsert: true },
        );
        await audit(
          u,
          await get(User, prev.user),
          "Now co-leader of " + c.name,
          { club: c.id },
        );
        await audit(u, next, "Leader of " + c.name, { club: c.id });
        return c;
      }),
    perm("manage_clubs"),
  );
  route("post", "/clubs/:key/join", {}, (u, b, p) =>
    tx(async () => {
      const c = await get(Club, p.key),
        filter = { user: u._id, club: p.key },
        m = await Member.findOne(filter);
      if (m) {
        check(m.role === "invited", "Already requested or joined", 409);
        m.role = "member";
        await m.save();
        await audit(u, u, "Joined " + c.name, p);
        return m;
      }
      return Member.create({ ...filter, role: "requested", addedBy: u._id });
    }),
  );
  route(
    "get",
    "/clubs/:key/members",
    {},
    async (u, b, p, q) => {
      check((await lead(u, p.key)) || can(u, "manage_clubs"));
      return select(
        Member.find({ club: p.key })
          .populate("user", "name email")
          .sort({ joinedAt: -1 }),
        q,
      );
    },
    undefined,
    page,
  );
  route(
    "post",
    "/clubs/:key/members",
    { email, role: z.enum(["invited", "member", "co_leader", "remove"]) },
    (u, b, p) =>
      tx(async () => {
        const c = await get(Club, p.key),
          user = await byEmail(b.email);
        check((await lead(u, p.key, ["leader"])) || can(u, "manage_clubs"));
        const filter = { user: user.id, club: c.id },
          m = await Member.findOne(filter);
        check(m?.role !== "leader");
        if (b.role === "invited") check(!m, "Already listed", 409);
        else
          check(
            m &&
              (b.role === "remove" ||
                ["member", "co_leader"].includes(m.role) ||
                (m.role === "requested" && b.role === "member")),
            "Invalid member change",
            409,
          );
        if (b.role === "remove") await m.deleteOne();
        else
          await Member.findOneAndUpdate(
            filter,
            { role: b.role, addedBy: u._id },
            { upsert: true },
          );
        await audit(u, user, c.name + " • " + b.role, p);
        return b;
      }),
  );

  const decorate = (q) =>
    q.populate("venue", "name location").populate("club", "name");
  route(
    "get",
    "/events",
    {},
    async (u, b, p, q) => {
      const filter = { college, status: q.status || "approved" };
      if (q.club) filter.club = q.club;
      if (filter.status !== "approved")
        check(can(u, "approve_events") || (q.club && (await lead(u, q.club))));
      if (q.category) filter.category = q.category;
      if (q.search)
        filter.title = {
          $regex: q.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
          $options: "i",
        };
      if (q.date) {
        const d = new Date(q.date + "T00:00:00+05:30");
        filter.startTime = { $gte: d, $lt: new Date(+d + 86400000) };
      } else if (q.upcoming) filter.endTime = { $gt: new Date() };
      return select(
        decorate(Event.find(filter).sort({ startTime: 1, _id: 1 })),
        q,
      );
    },
    [],
    {
      ...page,
      category: text.optional(),
      search: text.optional(),
      date: z.iso.date().optional(),
      club: id.optional(),
      status: z
        .enum(["pending", "approved", "rejected", "cancelled"])
        .optional(),
      upcoming: z.literal("1").optional(),
    },
  );
  route(
    "get",
    "/events/:key",
    {},
    async (u, b, p) => {
      const e = check(
        await decorate(Event.findById(p.key)),
        "Event not found",
        404,
      );
      if (e.status !== "approved")
        check(can(u, "approve_events") || (await lead(u, e.club._id)));
      return e;
    },
    [],
  );
  async function save(u, b, e) {
    const club = await get(Club, e?.club || b.club);
    check((await lead(u, club.id)) || can(u, "approve_events"));
    if (e)
      check(
        e.status !== "cancelled" &&
          !(await Reg.exists({ event: e.id, status: { $ne: "cancelled" } })),
        "Cannot edit after signups open with participants",
        409,
      );
    await schedule(b, e?.id);
    const data = {
      ...b,
      status:
        club.isTrusted || can(u, "approve_events") ? "approved" : "pending",
    };
    return e
      ? Object.assign(e, data).save()
      : Event.create({ ...data, createdBy: u._id, college });
  }
  route("post", "/events", { ...eventFields, club: id }, (u, b) =>
    tx(() => save(u, b)),
  );
  route("put", "/events/:key", eventFields, (u, b, p) =>
    tx(async () => save(u, b, await get(Event, p.key))),
  );
  route(
    "patch",
    "/events/:key",
    { status: z.enum(["approved", "rejected"]) },
    (u, b, p) =>
      tx(async () => {
        const e = await get(Event, p.key);
        check(e.status === "pending", "Already reviewed", 409);
        e.status = b.status;
        await e.save();
        await notify(
          await get(User, e.createdBy),
          "review",
          e.title + " • " + e.status,
          2,
        );
        return e;
      }),
    perm("approve_events"),
  );
  route("delete", "/events/:key", {}, (u, b, p) =>
    tx(async () => {
      const e = await get(Event, p.key);
      check(can(u, "approve_events") || (await lead(u, e.club)));
      check(e.status !== "cancelled", "Already cancelled", 409);
      e.status = "cancelled";
      e.seatsTaken = 0;
      await e.save();
      const filter = { event: e.id, status: { $ne: "cancelled" } };
      await broadcast(filter, "Cancelled: " + e.title, 2);
      await Reg.updateMany(filter, {
        status: "cancelled",
        $unset: { qrToken: 1 },
      });
      return e;
    }),
  );
  // Every seat-changing operation writes the event first, including waitlist inserts.
  route(
    "post",
    "/events/:key/register",
    {},
    (u, b, p) =>
      tx(async () => {
        const filter = {
          _id: p.key,
          status: "approved",
          registrationDeadline: { $gt: new Date() },
        };
        const seat = await Event.findOneAndUpdate(
          { ...filter, $expr: { $lt: ["$seatsTaken", "$capacity"] } },
          { $inc: { seatsTaken: 1 } },
        );
        const e =
          seat ||
          (await Event.findOneAndUpdate(filter, { $inc: { revision: 1 } }));
        check(e, "Registration closed", 409);
        const status = seat ? "confirmed" : "waitlisted";
        const reg = await Reg.findOneAndUpdate(
          { event: p.key, user: u._id, status: "cancelled" },
          {
            status,
            queuedAt: new Date(),
            reminded: [],
            qrToken: token(),
            paymentStatus: e.fee ? "pending" : "waived",
          },
          { upsert: true, returnDocument: "after" },
        );
        await notify(u, "registration", e.title + " • " + status, 1, reg.id);
        return reg;
      }),
    [requireAuth, limit(30, (r) => String(r.user._id))],
  );
  route("delete", "/events/:key/register", {}, (u, b, p) =>
    tx(async () => {
      const e = check(
        await Event.findOneAndUpdate(
          { _id: p.key, status: "approved", startTime: { $gt: new Date() } },
          { $inc: { revision: 1 } },
        ),
        "Event already started or closed",
        409,
      );
      const r = check(
        await Reg.findOneAndUpdate(
          {
            event: e.id,
            user: u._id,
            status: { $ne: "cancelled" },
            checkedIn: false,
          },
          { status: "cancelled", $unset: { qrToken: 1 } },
        ),
        "Ticket unavailable",
        409,
      );
      if (r.status === "confirmed") {
        const next = await Reg.findOneAndUpdate(
          { event: e.id, status: "waitlisted" },
          { status: "confirmed" },
          { sort: { queuedAt: 1, _id: 1 }, returnDocument: "after" },
        );
        if (next)
          await notify(
            await get(User, next.user),
            "promotion",
            "Seat confirmed for " + e.title,
            1,
            next.id,
          );
        else await Event.updateOne({ _id: e.id }, { $inc: { seatsTaken: -1 } });
      }
      await notify(u, "cancellation", "Booking cancelled: " + e.title, 2);
      return { cancelled: true };
    }),
  );
  route(
    "get",
    "/tickets",
    {},
    async (u, b, p, q) => {
      const rows = await select(
        Reg.find({ user: u._id, status: { $ne: "cancelled" } })
          .select("+qrToken")
          .sort({ updatedAt: -1 })
          .populate({
            path: "event",
            populate: { path: "venue", select: "name" },
          })
          .lean(),
        q,
      );
      return Promise.all(
        rows.map(async ({ qrToken, ...r }) => ({
          ...r,
          qr: r.status === "confirmed" ? await qr.toDataURL(qrToken) : null,
        })),
      );
    },
    undefined,
    page,
  );
  route(
    "post",
    "/events/:key/checkin",
    { token: z.string().regex(/^[a-f0-9]{64}$/) },
    async (u, b, p) => {
      const e = await get(Event, p.key);
      await organizer(u, e);
      check(e.status === "approved", "Event is not active", 409);
      return check(
        await Reg.findOneAndUpdate(
          {
            event: p.key,
            qrToken: b.token,
            status: "confirmed",
            checkedIn: false,
          },
          { checkedIn: true, checkedInAt: new Date() },
          { returnDocument: "after" },
        ).populate("user", "name"),
        "Invalid or already used ticket",
        409,
      );
    },
  );
  route(
    "post",
    "/events/:key/feedback",
    { rating: z.number().int().min(1).max(5), comment: z.string().max(1500) },
    async (u, b, p) => {
      const filter = { event: p.key, user: u._id };
      check(await Reg.exists({ ...filter, checkedIn: true }));
      return Feedback.create({ ...filter, ...b });
    },
  );
  function participants(key) {
    return Reg.find({ event: key, status: { $ne: "cancelled" } })
      .populate("user", "name email department")
      .sort({ queuedAt: 1 });
  }
  route(
    "get",
    "/events/:key/registrants",
    {},
    async (u, b, p, q, res) => {
      await organizer(u, await get(Event, p.key));
      if (!q.csv) return select(participants(p.key), q);
      res.attachment("registrations.csv").type("text/csv");
      res.write("Name,Email,Department,Status,Checked in\r\n");
      const escape = (v) =>
        '"' +
        String(v ?? "")
          .replace(/^([\s]*[=+@-]|[\t\r\n])/, "'$1")
          .replaceAll('"', '""') +
        '"';
      for await (const r of participants(p.key).cursor()) {
        if (res.destroyed) break;
        if (
          !res.write(
            [
              r.user.name,
              r.user.email,
              r.user.department,
              r.status,
              r.checkedIn,
            ]
              .map(escape)
              .join(",") + "\r\n",
          )
        )
          await require("events").once(res, "drain");
      }
      res.end();
    },
    undefined,
    { ...page, csv: z.literal("1").optional() },
  );
  async function broadcast(filter, message, priority) {
    const ids = await Reg.distinct("user", filter);
    for (const user of await User.find({ _id: { $in: ids }, isActive: true }))
      await notify(
        user,
        priority === 2 ? "cancellation" : "announcement",
        message,
        priority,
      );
  }
  route("post", "/events/:key/announce", { message: body }, async (u, b, p) => {
    const e = await get(Event, p.key);
    check(can(u, "send_announcements") || (await lead(u, e.club)));
    await broadcast(
      { event: e.id, status: { $ne: "cancelled" } },
      e.title + ": " + b.message,
      4,
    );
    return true;
  });
  route("post", "/clubs/:key/announce", { message: body }, async (u, b, p) => {
    check(can(u, "send_announcements") || (await lead(u, p.key)));
    const ids = await Member.distinct("user", {
      club: p.key,
      role: { $in: ["member", "leader", "co_leader"] },
    });
    for (const user of await User.find({ _id: { $in: ids }, isActive: true }))
      await notify(user, "announcement", b.message, 4);
    return true;
  });
  route(
    "get",
    "/analytics",
    {},
    async (u, b, p, q) => {
      const [result] = await Reg.aggregate([
        { $match: { status: "confirmed" } },
        {
          $lookup: {
            from: "events",
            localField: "event",
            foreignField: "_id",
            as: "e",
          },
        },
        { $unwind: "$e" },
        { $match: { "e.college": college } },
        {
          $facet: {
            events: [
              {
                $group: {
                  _id: "$event",
                  title: { $first: "$e.title" },
                  count: { $sum: 1 },
                  attended: { $sum: { $cond: ["$checkedIn", 1, 0] } },
                },
              },
              { $addFields: { rate: { $divide: ["$attended", "$count"] } } },
              { $sort: { count: -1 } },
              { $skip: (q.page - 1) * q.limit },
              { $limit: q.limit },
            ],
            categories: [{ $sortByCount: "$e.category" }, { $limit: q.limit }],
            trends: [
              {
                $group: {
                  _id: {
                    $dateToString: {
                      format: "%Y-%m",
                      date: "$queuedAt",
                      timezone: "Asia/Kolkata",
                    },
                  },
                  count: { $sum: 1 },
                },
              },
              { $sort: { _id: -1 } },
              { $limit: q.limit },
            ],
          },
        },
      ]);
      return result;
    },
    perm("view_analytics"),
    page,
  );
  api.post(
    "/poster",
    requireAuth,
    require("express").raw({
      type: ["image/jpeg", "image/png", "image/webp"],
      limit: "5mb",
    }),
    async (req, res) => {
      check(
        can(req.user, "approve_events") ||
          (await Member.exists({
            user: req.user._id,
            role: { $in: ["leader", "co_leader"] },
          })),
      );
      check(env.CLOUDINARY_URL, "Image hosting is not configured", 503);
      check(Buffer.isBuffer(req.body), "Choose an image", 400);
      const cloud = require("cloudinary").v2,
        sharp = require("sharp");
      let data;
      for (const width of [1200, 900, 600, 400]) {
        data = await sharp(req.body, { limitInputPixels: 24000000 })
          .rotate()
          .resize({
            width,
            height: 1600,
            fit: "inside",
            withoutEnlargement: true,
          })
          .webp({ quality: 72 })
          .toBuffer();
        if (data.length < 300000) break;
      }
      check(data.length < 300000, "Image too large", 413);
      const result = await new Promise((resolve, reject) =>
        cloud.uploader
          .upload_stream(
            { folder: "fiesta", resource_type: "image" },
            (err, r) => (err ? reject(err) : resolve(r)),
          )
          .end(data),
      );
      ok(res, result.secure_url);
    },
  );
};
