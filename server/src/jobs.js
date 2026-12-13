const db = require("mongoose"),
  env = require("./config/env");
const {
  User,
  Event,
  Registration: Reg,
  EmailJob: Job,
  Notification,
} = require("./models");
const Budget = db.model(
  "DailyBudget",
  new db.Schema({
    _id: String,
    count: Number,
    expires: { type: Date, expires: 0 },
  }),
);
const shareLinkAdapter = {
  sendToChannel(channel, target, message) {
    const value = encodeURIComponent(target + " • " + message);
    return channel === "whatsapp"
      ? "https://wa.me/?text=" + value
      : "https://t.me/share/url?url=" +
          encodeURIComponent(env.CLIENT_ORIGIN) +
          "&text=" +
          value;
  },
};
async function notify(user, type, message, priority, registration) {
  const prefs = user.notificationPrefs || {};
  if (prefs.inApp !== false || type === "role")
    await Notification.create({
      user: user._id,
      type,
      message: message.slice(0, 500),
    });
  if (type !== "hour" && (prefs.email !== false || type === "role"))
    await Job.create({
      to: user.email,
      type,
      registration,
      priority,
      subject: "Fiesta • " + type,
      html: message
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;"),
    });
}
// A reminder is claimed in the same transaction as its delivery records.
async function reminders() {
  const now = Date.now();
  for (const event of await Event.find({
    status: "approved",
    startTime: { $gt: new Date(now), $lte: new Date(now + 86400000) },
  })) {
    const type = event.startTime - now <= 3600000 ? "hour" : "day";
    const filter = {
      event: event.id,
      status: "confirmed",
      reminded: { $ne: type },
    };
    for (const { _id } of await Reg.find(filter).select("_id").limit(100)) {
      await db.connection.transaction(async () => {
        const r = await Reg.findOneAndUpdate(
          { ...filter, _id },
          { $addToSet: { reminded: type } },
        );
        if (!r) return;
        const u = await User.findById(r.user);
        if (u?.isActive)
          await notify(
            u,
            type,
            event.title +
              " starts " +
              event.startTime.toLocaleString("en-IN", {
                timeZone: "Asia/Kolkata",
              }) +
              " IST",
            3,
            r.id,
          );
      });
    }
  }
}
let busy = false;
async function tick() {
  if (busy) return;
  busy = true;
  try {
    await reminders();
    if (
      !env.SMTP_USER ||
      !env.SMTP_PASS ||
      !env.SMTP_FROM ||
      !env.EMAIL_DAILY_LIMIT
    )
      return;
    const smtp = require("nodemailer").createTransport({
      host: "smtp-relay.brevo.com",
      port: 587,
      requireTLS: true,
      connectionTimeout: 10000,
      socketTimeout: 20000,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    });
    for (let n = 0; n < 10; n++) {
      const now = new Date(),
        day = now.toISOString().slice(0, 10);
      const job = await Job.findOneAndUpdate(
        {
          status: "queued",
          sendAfter: { $lte: now },
          $or: [{ lease: null }, { lease: { $lt: now } }],
        },
        { lease: new Date(+now + 180000) },
        { sort: { priority: 1, sendAfter: 1 }, returnDocument: "after" },
      );
      if (!job) break;
      const done = async (status) => {
        job.status = status;
        job.completedAt = new Date();
        await job.save();
      };
      let html = job.html,
        attachments = [];
      if (job.registration) {
        const r = await Reg.findById(job.registration)
          .select("+qrToken")
          .populate("event user");
        if (
          !r ||
          r.status === "cancelled" ||
          !r.user.isActive ||
          !r.user.notificationPrefs.email ||
          r.event.startTime <= now ||
          r.event.status !== "approved" ||
          (job.type === "day" &&
            (r.status !== "confirmed" || r.event.startTime - now <= 3600000))
        ) {
          await done("skipped");
          continue;
        }
        if (r.status === "confirmed" && job.priority === 1) {
          attachments = [
            {
              filename: "ticket.png",
              content: await require("qrcode").toBuffer(r.qrToken),
              cid: "ticket",
            },
          ];
          html += '<br><img src="cid:ticket" alt="QR ticket">';
        }
      }
      // Reserve each SMTP attempt against a shared UTC-day counter, including retries.
      await Budget.updateOne(
        { _id: day },
        { $setOnInsert: { count: 0, expires: new Date(+now + 604800000) } },
        { upsert: true },
      );
      if (
        !(await Budget.findOneAndUpdate(
          { _id: day, count: { $lt: env.EMAIL_DAILY_LIMIT } },
          { $inc: { count: 1 } },
        ))
      ) {
        job.lease = null;
        await job.save();
        break;
      }
      job.attempts++;
      try {
        await smtp.sendMail({
          from: env.SMTP_FROM,
          to: job.to,
          subject: job.subject,
          html,
          attachments,
          messageId: "<" + job.id + "@fiesta.local>",
        });
      } catch {
        job.error = "SMTP delivery failed";
        job.lease = null;
        if (job.attempts >= 3) await done("failed");
        else {
          job.sendAfter = new Date(Date.now() + 60000 * 2 ** job.attempts);
          await job.save();
        }
        continue;
      }
      await done("sent");
    }
  } catch {
    console.error("Fiesta scheduled job failed");
  } finally {
    busy = false;
  }
}
module.exports = {
  notify,
  sendToChannel: shareLinkAdapter.sendToChannel,
  reminders,
  start() {
    void tick();
    require("node-cron").schedule("* * * * *", tick);
  },
};
