const env = require("./config/env");
const mongoose = require("mongoose");
const app = require("./app");
async function start() {
  await mongoose.connect(env.MONGODB_URI, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 15000,
  });
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  require("./jobs").start();
  const server = app.listen(env.PORT, () => console.log("Fiesta ready"));
  for (const signal of ["SIGTERM", "SIGINT"])
    process.once(signal, () => server.close(() => mongoose.disconnect()));
}
start().catch(() => {
  console.error("Database startup failed. Check Atlas access and indexes.");
  process.exit(1);
});
