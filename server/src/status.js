const express = require("express");
const helmet = require("helmet");
const { z } = require("zod");

// Explicit maintenance mode keeps liveness separate from database readiness.
module.exports = function statusOnly() {
  const app = express();
  app.use(helmet());
  app.get("/health", (req, res) =>
    res.json({
      success: true,
      data: { status: "ok", mode: "maintenance", database: "disconnected" },
      error: null,
    }),
  );
  app.get("/", (req, res) =>
    res
      .type("text")
      .send(
        "Fiesta | College events\n\nAccount services are offline. The database is not connected.\n",
      ),
  );
  app.use((req, res) =>
    res.status(503).json({
      success: false,
      data: null,
      error: {
        code: "DATABASE_OFFLINE",
        message: "Account services are offline.",
        details: null,
      },
    }),
  );
  return app;
};
if (require.main === module) {
  const port = z.coerce
    .number()
    .int()
    .min(1)
    .max(65535)
    .parse(process.env.PORT || 4000);
  module.exports().listen(port, () => console.log("Fiesta maintenance mode"));
}
