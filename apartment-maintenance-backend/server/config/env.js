const path = require("path");

// Tests set every variable themselves, so a developer's .env (real mail and
// database credentials) is never picked up by a test run.
if (process.env.NODE_ENV !== "test") {
  require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });
}

const e = process.env;
const nodeEnv = e.NODE_ENV || "development";
const isProd = nodeEnv === "production";
const frontendUrl = (e.FRONTEND_URL || "http://localhost:5173").replace(/\/$/, "");

const env = {
  nodeEnv,
  isProd,
  isTest: nodeEnv === "test",
  port: Number(e.PORT) || 5500,
  mongoUri: e.MONGO_URI,
  jwtSecret: e.JWT_SECRET,
  sessionHours: Number(e.SESSION_HOURS) || 8,
  frontendUrl,
  corsOrigins: (e.CORS_ORIGINS || frontendUrl).split(",").map((o) => o.trim()),
  trustProxy: Number(e.TRUST_PROXY) || 0,
  email: { user: e.EMAIL_USER, pass: e.EMAIL_PASS },
  mailboxlayerKey: e.MAILBOXLAYER_KEY,
  paypal: {
    clientId: e.PAYPAL_CLIENT_ID,
    secret: e.PAYPAL_CLIENT_SECRET,
    // Anything other than an explicit "live" stays in the sandbox.
    mode: e.PAYPAL_MODE === "live" ? "live" : "sandbox",
    apiBase: isProd ? undefined : e.PAYPAL_API_BASE,
    currency: e.PAYPAL_CURRENCY || "USD",
    inrPerUnit: Number(e.PAYPAL_INR_PER_UNIT) || 83,
  },
  // Months and due dates follow the apartment's clock, not the server's.
  timezone: e.APP_TIMEZONE || "Asia/Kolkata",
  // Parts of the portal this apartment does not use. Each is off unless set to "true".
  features: {
    publicSignup: e.ALLOW_PUBLIC_SIGNUP === "true",
    staff: e.ENABLE_STAFF === "true",
    rent: e.ENABLE_RENT === "true",
  },
  uploadDir: path.resolve(e.UPLOAD_DIR || path.join(__dirname, "..", "uploads")),
  maxUploadBytes: (Number(e.MAX_UPLOAD_MB) || 5) * 1024 * 1024,
};

env.assertRequired = () => {
  const missing = [["MONGO_URI", env.mongoUri], ["JWT_SECRET", env.jwtSecret]]
    .filter(([, value]) => !value)
    .map(([name]) => name);
  if (missing.length) throw new Error(`Missing environment variables: ${missing.join(", ")}`);
  if (isProd && env.jwtSecret.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 characters in production");
  }
};

module.exports = env;
