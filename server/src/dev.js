// Local, disposable development server. No Atlas credentials or SMTP required.
if (process.env.NODE_ENV === "production") throw Error("Development only");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const { execFileSync } = require("child_process");
async function boot() {
  const repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const password = require("crypto").randomBytes(12).toString("hex");
  Object.assign(process.env, {
    MONGODB_URI: repl.getUri("fiesta_dev"),
    JWT_SECRET: require("crypto").randomBytes(48).toString("hex"),
    COLLEGE: "Demo",
    EMAIL_DOMAIN: "",
    CLIENT_ORIGIN: "http://localhost:5173",
    PORT: "4000",
    SEED_PASSWORD: password,
    NODE_ENV: "development",
    SMTP_USER: "",
    SMTP_PASS: "",
  });
  execFileSync(process.execPath, [require.resolve("./seed")], {
    stdio: "inherit",
  });
  console.log(
    "Local demo only. user0@example.org (admin) or user8@example.org (student). Password:",
    password,
  );
  delete process.env.SEED_PASSWORD;
  require("./server");
}
boot().catch(() => {
  console.error("Development setup failed");
  process.exit(1);
});
