const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const cookies = require("cookie-parser");
const { rateLimit, ipKeyGenerator } = require("express-rate-limit");
const { z } = require("zod");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const env = require("./config/env");
const { User, AuditLog, ClubMember } = require("./models");
const { identify, requireAuth, fail } = require("./middleware/access");
const app = express();
const prod = env.NODE_ENV === "production";
app.set("trust proxy", prod ? 1 : false);
app.use(helmet(), cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
const ok = (res, data, status = 200) =>
  res.status(status).json({ success: true, data, error: null });
app.get("/health", (req, res) => ok(res, { status: "ok" }));
const api = express.Router();
app.use("/api/v1", api);
const limit = (max, keyGenerator) =>
  rateLimit({
    windowMs: 900000,
    limit: max,
    keyGenerator,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler: () => fail(429, "RATE_LIMIT", "Try again later"),
  });
api.use(
  (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (req.method !== "GET" && req.method !== "HEAD") {
      if (req.headers.origin && req.headers.origin !== env.CLIENT_ORIGIN)
        fail(403, "ORIGIN", "Origin rejected");
      if (!req.is("application/json"))
        fail(415, "CONTENT_TYPE", "Use application/json");
    }
    if (!["/audit", "/memberships"].includes(req.path))
      z.strictObject({}).parse(req.query);
    next();
  },
  express.json({ limit: "16kb" }),
  cookies(),
  identify,
  limit(1800, (req) =>
    req.user ? String(req.user._id) : ipKeyGenerator(req.ip),
  ),
);
const credentials = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).email(),
  password: z
    .string()
    .min(10)
    .refine((p) => Buffer.byteLength(p) <= 72),
});
const signup = credentials.extend({
  name: z.string().trim().min(1).max(100),
  department: z.string().trim().max(100).optional(),
  year: z.number().int().min(1).max(10).optional(),
});
const opts = { httpOnly: true, secure: prod, sameSite: "lax", path: "/" };
function session(res, user, status) {
  const token = jwt.sign({}, env.JWT_SECRET, {
    subject: String(user._id),
    issuer: "fiesta",
    expiresIn: "7d",
  });
  res.cookie("fiesta", token, { ...opts, maxAge: 604800000 });
  const data = user.toObject();
  delete data.passwordHash;
  return ok(res, data, status);
}
const throttle = limit(10);
api.post("/auth/register", throttle, async (req, res) => {
  const { password, ...input } = signup.parse(req.body);
  if (env.EMAIL_DOMAIN && !input.email.endsWith("@" + env.EMAIL_DOMAIN))
    fail(403, "DOMAIN", "Use your college email");
  const user = await User.create({
    ...input,
    passwordHash: await bcrypt.hash(password, 11),
    college: env.COLLEGE,
  });
  session(res, user, 201);
});
const dummy = bcrypt.hashSync("invalid", 11);
api.post("/auth/login", throttle, async (req, res) => {
  const { email, password } = credentials.parse(req.body);
  const user = await User.findOne({
    email,
    college: env.COLLEGE,
    isActive: true,
  }).select("+passwordHash");
  const match = await bcrypt.compare(password, user?.passwordHash || dummy);
  if (!user || !match) fail(401, "LOGIN", "Invalid credentials");
  session(res, user, 200);
});
api.post("/auth/logout", (req, res) => {
  z.strictObject({}).parse(req.body);
  res.clearCookie("fiesta", opts);
  ok(res, null);
});
api.get("/auth/me", requireAuth, (req, res) => ok(res, req.user));
const page = z.strictObject({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
function list(Model, filter) {
  return async (req, res) => {
    const { page: p, limit } = page.parse(req.query);
    const rows = await Model.find(filter(req))
      .sort({ createdAt: -1, _id: -1 })
      .skip((p - 1) * limit)
      .limit(limit)
      .lean();
    ok(res, { rows, page: p, limit });
  };
}
api.get(
  "/audit",
  requireAuth,
  (req, res, next) => {
    if (req.user.role === "member") fail(403, "FORBIDDEN", "Access denied");
    next();
  },
  list(AuditLog, () => ({})),
);
api.get(
  "/memberships",
  requireAuth,
  list(ClubMember, (req) => ({ user: req.user._id })),
);
app.use(() => fail(404, "NOT_FOUND", "Route not found"));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  let status = 500,
    code = "INTERNAL",
    message = "Unexpected error",
    details = null;
  if (err.publicError) ({ status, code, message } = err);
  else if (err instanceof z.ZodError) {
    status = 400;
    code = "INVALID";
    message = "Invalid request";
    details = err.issues.map((i) => i.path.join("."));
  } else if (err.code === 11000) {
    status = 409;
    code = "CONFLICT";
    message = "Record already exists";
  } else if (err.status >= 400 && err.status < 500) {
    status = err.status;
    code = "INVALID";
    message = "Invalid request";
  }
  res
    .status(status)
    .json({ success: false, data: null, error: { code, message, details } });
});
module.exports = app;
