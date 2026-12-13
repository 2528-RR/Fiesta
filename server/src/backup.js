const db = require("mongoose"),
  env = require("./config/env");
const { once } = require("events");
require("./models");
async function write(s) {
  if (!process.stdout.write(s)) await once(process.stdout, "drain");
}
async function run() {
  await db.connect(env.MONGODB_URI);
  await write("{");
  let first = true;
  for (const name of Object.keys(db.models)) {
    await write((first ? "" : ",") + JSON.stringify(name) + ":[");
    first = false;
    let comma = "";
    for await (const row of db.models[name].collection.find({})) {
      await write(comma + JSON.stringify(row));
      comma = ",";
    }
    await write("]");
  }
  await write("}");
}
run()
  .catch(() => {
    console.error("Export incomplete");
    process.exitCode = 1;
  })
  .finally(() => db.disconnect());
