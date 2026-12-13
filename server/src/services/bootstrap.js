const { User, AuditLog, Notification, EmailJob } = require("../models");
const { z } = require("zod");
// A fixed audit id prevents two simultaneous bootstrap attempts from winning.
async function bootstrap(email, college) {
  const normalized = z.string().trim().toLowerCase().email().parse(email);
  return User.db.transaction(async (session) => {
    if (await User.exists({ role: "super_admin" }).session(session))
      throw Error("Already initialized");
    const user = await User.findOneAndUpdate(
      { email: normalized, college, isActive: true, role: "member" },
      { $set: { role: "super_admin" } },
      { new: true, session },
    );
    if (!user) throw Error("No matching member");
    await AuditLog.create(
      [
        {
          _id: "000000000000000000000001",
          actor: user._id,
          target: String(user._id),
          action: "bootstrap",
          details: {
            source: "operator command",
            from: "member",
            to: "super_admin",
          },
        },
      ],
      { session },
    );
    const message = "You have been appointed Fiesta super administrator.";
    await Notification.create([{ user: user._id, type: "role", message }], {
      session,
    });
    await EmailJob.create(
      [
        {
          to: user.email,
          type: "role",
          subject: "Fiesta access updated",
          html: message,
          priority: 1,
        },
      ],
      { session },
    );
  });
}
module.exports = bootstrap;
if (require.main === module) {
  const env = require("../config/env");
  const mongoose = require("mongoose");
  mongoose
    .connect(env.MONGODB_URI)
    .then(() => bootstrap(process.argv[2], env.COLLEGE))
    .then(() => console.log("Administrator appointed"))
    .catch(() => {
      console.error(
        "Bootstrap failed. Check member, existing admin and replica set.",
      );
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}
