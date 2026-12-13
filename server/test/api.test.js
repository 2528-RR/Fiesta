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
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const request = require("supertest");
const app = require("../src/app");
const { User, ClubMember } = require("../src/models");
const {
  requirePermission,
  requireClubRole,
} = require("../src/middleware/access");
jest.setTimeout(180000);
let db;
beforeAll(async () => {
  db = await MongoMemoryServer.create();
  await mongoose.connect(db.getUri(), { serverSelectionTimeoutMS: 5000 });
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
});
afterAll(async () => {
  await mongoose.disconnect();
  await db?.stop();
});
const auth = "/api/v1/auth/";
const login = { email: "Test@example.org", password: "test only password" };
test("health, registration, normalized login, logout and revocation", async () => {
  await request(app).get("/health").expect(200);
  const a = request.agent(app);
  await a
    .post(auth + "register")
    .send({ ...login, name: "Test", role: "admin" })
    .expect(400);
  const r = await a
    .post(auth + "register")
    .send({ ...login, name: "Test" })
    .expect(201);
  expect(r.body.data.passwordHash).toBeUndefined();
  expect(r.headers["set-cookie"][0]).toMatch(/HttpOnly/);
  await a.get(auth + "me").expect(200);
  await a.get("/api/v1/audit").expect(403);
  await a
    .post(auth + "logout")
    .send({})
    .expect(200);
  await a.get(auth + "me").expect(401);
  await a
    .post(auth + "login")
    .send({ ...login, password: "incorrect password" })
    .expect(401);
  await a
    .post(auth + "login")
    .send(login)
    .expect(200);
  await User.updateOne({}, { role: "admin" });
  await a.get("/api/v1/audit?limit=101").expect(400);
  await a.get("/api/v1/audit?limit=10").expect(200);
  await User.updateOne({}, { isActive: false });
  await a.get(auth + "me").expect(401);
});
test("denies foreign origins and query operators", async () => {
  await request(app)
    .post(auth + "login")
    .set("Origin", "https://example.org")
    .send(login)
    .expect(403);
  await request(app)
    .get(auth + "me?$where=test")
    .expect(400);
});
test("delegated permissions are scoped", () => {
  const gate = requirePermission("manage_users"),
    next = jest.fn();
  const user = { role: "admin", permissions: [] };
  expect(() => gate({ user }, {}, next)).toThrow("Access denied");
  user.permissions.push("manage_users");
  gate({ user }, {}, next);
  expect(next).toHaveBeenCalledTimes(1);
});
test("club role isolation and unique leadership", async () => {
  const id = () => new mongoose.Types.ObjectId();
  const club = id(),
    user = id();
  await ClubMember.create({ club, user, addedBy: user, role: "leader" });
  await expect(
    ClubMember.create({ club, user: id(), addedBy: user, role: "leader" }),
  ).rejects.toMatchObject({ code: 11000 });
  const gate = requireClubRole(["leader"]),
    next = jest.fn();
  const req = {
    params: { clubId: String(club) },
    user: { _id: user, role: "member" },
  };
  await gate(req, {}, next);
  expect(next).toHaveBeenCalledTimes(1);
  req.params.clubId = String(id());
  await expect(gate(req, {}, next)).rejects.toThrow("Access denied");
});

test("maintenance server reports its state and rejects account traffic", async () => {
  const maintenance = require("../src/status")();
  const result = await request(maintenance).get("/health").expect(200);
  expect(result.body.data.database).toBe("disconnected");
  await request(maintenance)
    .post(auth + "register")
    .send(login)
    .expect(503);
});
