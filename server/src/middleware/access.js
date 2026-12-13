const jwt = require("jsonwebtoken");
const env = require("../config/env");
const { User, ClubMember, permissions } = require("../models");
const fail = (status, code, message) => {
  throw Object.assign(new Error(message), { status, code, publicError: true });
};
const denied = () => fail(403, "FORBIDDEN", "Access denied");
async function identify(req, res, next) {
  let payload;
  try {
    payload = jwt.verify(req.cookies.fiesta, env.JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: "fiesta",
    });
  } catch {
    return next();
  }
  // Resolve current access on each request so revocation is immediate.
  req.user = await User.findOne({
    _id: payload.sub,
    isActive: true,
    college: env.COLLEGE,
  }).lean();
  next();
}
function requireAuth(req, res, next) {
  if (!req.user) fail(401, "UNAUTHORIZED", "Sign in required");
  next();
}
function requirePermission(permission) {
  if (!permissions.includes(permission)) throw Error("Unknown permission");
  return (req, res, next) => {
    const { role, permissions } = req.user;
    if (
      role !== "super_admin" &&
      !(role === "admin" && permissions.includes(permission))
    )
      denied();
    next();
  };
}
function requireClubRole(roles) {
  return async (req, res, next) => {
    const club = req.params.clubId;
    if (!/^[a-f\d]{24}$/i.test(club)) fail(400, "INVALID", "Invalid club");
    if (req.user.role !== "super_admin") {
      req.membership = await ClubMember.findOne({
        club,
        user: req.user._id,
        role: { $in: roles },
      });
      if (!req.membership) denied();
    }
    next();
  };
}
module.exports = {
  identify,
  requireAuth,
  requirePermission,
  requireClubRole,
  fail,
};
