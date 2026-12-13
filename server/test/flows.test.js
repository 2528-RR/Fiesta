/** @jest-environment ./test/environment.js */
jest.mock("mongoose", () => global.fiestaMongoose);
Object.assign(process.env, {
  NODE_ENV: "test",
  JWT_SECRET: require("crypto").randomBytes(32).toString("hex"),
  COLLEGE: "Test",
  CLIENT_ORIGIN: "http://localhost:5173",
  EMAIL_DOMAIN: "",
  MONGODB_URI: "mongodb://localhost/test",
});
const db = require("mongoose"),
  app = require("../src/app"),
  request = require("supertest"),
  jwt = require("jsonwebtoken");
const {
  User,
  ClubMember,
  Event,
  Registration,
  AuditLog,
} = require("../src/models");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
jest.setTimeout(180000);
let replica;
afterAll(async () => {
  await db.disconnect();
  await replica?.stop();
});
test("leader transfer, concurrent capacity, waitlist FIFO and atomic check-in", async () => {
  replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await db.connect(replica.getUri());
  await Promise.all(Object.values(db.models).map((m) => m.init()));
  const users = await User.insertMany(
    Array.from({ length: 9 }, (_, i) => ({
      name: "User " + i,
      email: i + "@example.org",
      college: "Test",
      role: i ? "member" : "super_admin",
      passwordHash: "unused",
    })),
  );
  const call = (i, url, body = {}, method = "post") =>
    (request(app)[method])("/api/v1/" + url)
      .set(
        "Cookie",
        "fiesta=" +
          jwt.sign({}, process.env.JWT_SECRET, {
            subject: users[i].id,
            issuer: "fiesta",
          }),
      )
      .send(body);
  const club = (
    await call(0, "clubs", {
      name: "Arts",
      description: "Studio",
      leader: users[1].email,
      isTrusted: true,
    }).expect(200)
  ).body.data._id;
  await call(1, "clubs/" + club + "/transfer", {
    email: users[2].email,
  }).expect(403);
  await call(0, "clubs/" + club + "/transfer", {
    email: users[2].email,
  }).expect(200);
  expect(await ClubMember.countDocuments({ club, role: "leader" })).toBe(1);
  expect((await ClubMember.findOne({ club, user: users[1].id })).role).toBe(
    "co_leader",
  );
  expect(await AuditLog.countDocuments()).toBe(3);
  const venue = (
    await call(0, "venues", {
      name: "Hall",
      location: "A",
      capacity: 40,
    }).expect(200)
  ).body.data._id;
  const time = (n) => new Date(Date.now() + n * 3600000).toISOString();
  const event = {
    club,
    venue,
    title: "Paint",
    category: "Art",
    capacity: 2,
    description: "Watercolors",
    registrationDeadline: time(1),
    startTime: time(3),
    endTime: time(4),
  };
  const key = (await call(2, "events", event).expect(200)).body.data._id;
  await call(2, "events", event).expect(409);
  const path = "events/" + key;
  await Promise.all(
    [3, 4, 5, 6, 7, 8].map((i) => call(i, path + "/register").expect(200)),
  );
  expect((await Event.findById(key)).seatsTaken).toBe(2);
  expect(await Registration.countDocuments({ status: "confirmed" })).toBe(2);
  const oldest = await Registration.findOne({ status: "waitlisted" }).sort({
    queuedAt: 1,
    _id: 1,
  });
  const confirmed = await Registration.findOne({ status: "confirmed" });
  await call(
    users.findIndex((u) => u._id.equals(confirmed.user)),
    path + "/register",
    {},
    "delete",
  ).expect(200);
  const promoted = await Registration.findById(oldest.id).select("+qrToken");
  expect(promoted.status).toBe("confirmed");
  const scan = () => call(2, path + "/checkin", { token: promoted.qrToken });
  expect(
    (await Promise.all([scan(), scan()])).map((r) => r.status).sort(),
  ).toEqual([200, 409]);
});

