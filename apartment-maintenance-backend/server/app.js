const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const { rateLimit } = require("express-rate-limit");
const mongoose = require("mongoose");
const env = require("./config/env");
const { errorHandler, notFoundHandler } = require("./middleware/error");

const limiter = (max, message) =>
  rateLimit({ windowMs: 15 * 60 * 1000, limit: max, standardHeaders: "draft-8", legacyHeaders: false, message: { message } });

const createApp = ({ rateLimits = true, authLimit = 30 } = {}) => {
  const app = express();
  app.disable("x-powered-by");
  if (env.trustProxy) app.set("trust proxy", env.trustProxy);

  app.use(helmet());
  app.use(cors({ origin: env.corsOrigins, credentials: true }));
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  if (rateLimits) {
    app.use("/api", limiter(1000, "Too many requests. Please slow down."));
    const credentials = limiter(authLimit, "Too many attempts. Try again in a few minutes.");
    for (const path of ["login", "register", "check-email", "forgot-password", "resend-verification", "reset-password"]) {
      app.use(`/api/auth/${path}`, credentials);
    }
  }

  app.get("/api/health", (req, res) => {
    const up = mongoose.connection.readyState === 1;
    res.status(up ? 200 : 503).json({ status: up ? "ok" : "unavailable", database: up ? "connected" : "disconnected" });
  });

  const routes = {
    auth: "auth",
    users: "users",
    properties: "properties",
    tenancies: "tenancies",
    tenants: "tenantRoutes",
    owner: "owner",
    complaints: "complaints",
    disputes: "disputes",
    "maintenance-schedules": "maintenanceSchedule",
    "maintenance-records": "maintenanceRecord",
    "maintenance-requests": "maintenanceRequests",
    maintenance: "maintenance",
    paypal: "paypal",
    payments: "payments",
    expenses: "expenses",
    notifications: "notifications",
    documents: "documents",
    dashboard: "dashboard",
    accounts: "accounts",
    settings: "settings",
  };
  app.use("/api/paypal", (req, res, next) =>
    env.features.rent ? next() : res.status(404).json({ message: "Online rent payment is switched off" })
  );
  for (const [path, file] of Object.entries(routes)) app.use(`/api/${path}`, require(`./routes/${file}`));

  // Uploaded files are deliberately not served statically; see /api/documents.
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
};

module.exports = createApp;
