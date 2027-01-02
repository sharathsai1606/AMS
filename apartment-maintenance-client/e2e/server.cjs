// Real API + seeded throwaway database for the browser tests. Never uses a .env file.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { createRequire } = require("module");

const backend = path.resolve(__dirname, "../../apartment-maintenance-backend/server");
const load = createRequire(path.join(backend, "package.json"));
const helpers = load("./tests/helpers");

Object.assign(process.env, {
  NODE_ENV: "test",
  // Optional parts start on so they stay covered; accounts.spec.js switches them off.
  ALLOW_PUBLIC_SIGNUP: "true",
  ENABLE_STAFF: "true",
  ENABLE_RENT: "true",
  JWT_SECRET: "end-to-end-secret-that-is-long-enough",
  FRONTEND_URL: "http://localhost:4173",
  UPLOAD_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "ams-e2e-")),
});

(async () => {
  helpers.findSystemMongod();
  // A stand-in PayPal, so checkout can be exercised without an account or money.
  const paypal = await helpers.fakePayPal();
  Object.assign(process.env, {
    PAYPAL_CLIENT_ID: "e2e-client",
    PAYPAL_CLIENT_SECRET: "e2e-secret",
    PAYPAL_API_BASE: `http://127.0.0.1:${paypal.server.address().port}`,
  });
  const { MongoMemoryServer } = load("mongodb-memory-server-core");
  const mongo = await MongoMemoryServer.create();
  await load("mongoose").connect(mongo.getUri("ams_e2e"));
  await load("./scripts/seedData")(process.env.E2E_PASSWORD);

  const express = load("express");
  const outer = express();
  // Test-only: lets the browser test follow emailed links.
  outer.get("/api/__test/outbox", (req, res) => res.json(load("./services/mail").outbox));
  outer.post("/api/__test/paypal/:mode", (req, res) => res.json({ mode: (paypal.state.nextCapture = req.params.mode) }));
  outer.post("/api/__test/features/:state", (req, res) => {
    const env = load("./config/env");
    for (const key of Object.keys(env.features)) env.features[key] = req.params.state === "on";
    res.json(env.features);
  });
  outer.use(load("./app")({ rateLimits: false }));
  outer.listen(5599, "127.0.0.1", () => console.log("e2e API ready"));
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
