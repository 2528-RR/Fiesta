require("dotenv").config({ quiet: true });
const { z } = require("zod");
const env = z
  .object({
    NODE_ENV: z
      .enum(["production", "development", "test"])
      .default("development"),
    PORT: z.coerce.number().int().positive().max(65535).default(4000),
    CLIENT_ORIGIN: z
      .string()
      .url()
      .refine((v) => new URL(v).origin === v),
    JWT_SECRET: z.string().min(32),
    COLLEGE: z.string().trim().min(1).max(200),
    MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\/.+/),
    CLOUDINARY_URL: z.string().url().optional(),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    SMTP_FROM: z.string().email().optional(),
    EMAIL_DOMAIN: z.string().trim().toLowerCase().default(""),
    EMAIL_DAILY_LIMIT: z.coerce.number().int().min(0).max(300).default(250),
  })
  .safeParse(process.env);
if (!env.success)
  throw Error(
    "Invalid configuration: " +
      Object.keys(env.error.flatten().fieldErrors).join(", "),
  );
if (
  env.data.NODE_ENV === "production" &&
  !env.data.CLIENT_ORIGIN.startsWith("https://")
)
  throw Error("HTTPS origin required");
module.exports = env.data;
