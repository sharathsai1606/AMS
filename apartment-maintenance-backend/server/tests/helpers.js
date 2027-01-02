// Each test file gets its own throwaway MongoDB and a fake PayPal server.
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");

const PASSWORD = "Passw0rd-test";

const findSystemMongod = () => {
  if (process.platform !== "win32" || process.env.MONGOMS_SYSTEM_BINARY) return;
  const root = "C:\\Program Files\\MongoDB\\Server";
  if (!fs.existsSync(root)) return;
  const bin = fs.readdirSync(root).sort().reverse().map((v) => path.join(root, v, "bin", "mongod.exe")).find(fs.existsSync);
  if (bin) process.env.MONGOMS_SYSTEM_BINARY = bin;
};

const fakePayPal = () => {
  const state = { orders: new Map(), nextCapture: "COMPLETED", calls: [] };
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      state.calls.push(`${req.method} ${req.url}`);
      const send = (status, data) => {
        res.writeHead(status, { "Content-Type": "application/json" });
        res.end(JSON.stringify(data));
      };
      if (req.url === "/v1/oauth2/token") return send(200, { access_token: "test-token", expires_in: 3600 });
      if (req.url === "/v2/checkout/orders") {
        const id = `ORDER-${state.orders.size + 1}`;
        state.orders.set(id, JSON.parse(body).purchase_units[0].amount);
        return send(201, { id, status: "CREATED" });
      }
      const capture = req.url.match(/^\/v2\/checkout\/orders\/([^/]+)\/capture$/);
      if (capture) {
        const id = capture[1];
        if (state.nextCapture === "DECLINE") return send(422, { details: [{ issue: "INSTRUMENT_DECLINED" }] });
        const amount = state.nextCapture === "WRONG_AMOUNT" ? { currency_code: "USD", value: "0.01" } : state.orders.get(id);
        return send(201, {
          id,
          status: "COMPLETED",
          purchase_units: [{ payments: { captures: [{ id: `CAP-${id}`, status: "COMPLETED", amount }] } }],
        });
      }
      send(404, {});
    });
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ server, state })));
};

const setup = async ({ seed = true } = {}) => {
  findSystemMongod();
  const paypal = await fakePayPal();
  const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), "ams-uploads-"));
  Object.assign(process.env, {
    NODE_ENV: "test",
    // On, so the existing tests keep covering these parts. Tests switch them off where needed.
    ALLOW_PUBLIC_SIGNUP: "true",
    ENABLE_STAFF: "true",
    ENABLE_RENT: "true",
    JWT_SECRET: "test-secret-that-is-long-enough-for-hs256",
    UPLOAD_DIR: uploadDir,
    PAYPAL_CLIENT_ID: "test-client",
    PAYPAL_CLIENT_SECRET: "test-secret",
    PAYPAL_API_BASE: `http://127.0.0.1:${paypal.server.address().port}`,
  });

  const { MongoMemoryServer } = require("mongodb-memory-server-core");
  const mongo = await MongoMemoryServer.create();
  const mongoose = require("mongoose");
  await mongoose.connect(mongo.getUri("ams_test"));
  await Promise.all(fs.readdirSync(path.join(__dirname, "..", "models")).filter((f) => f !== "shared.js").map((f) => require(`../models/${f}`).init()));

  const request = require("supertest");
  const createApp = require("../app");
  const app = createApp({ rateLimits: false });
  const people = seed ? await require("../scripts/seedData")(PASSWORD) : null;

  /** A supertest wrapper that sends this user's token on every call. */
  const as = async (user, password = PASSWORD) => {
    const res = await request(app).post("/api/auth/login").send({ email: user.email || user, password });
    if (res.status !== 200) throw new Error(`Login failed for ${user.email || user}: ${res.body.message}`);
    const wrap = (method) => (url) => request(app)[method](url).set("Authorization", `Bearer ${res.body.token}`);
    return { get: wrap("get"), post: wrap("post"), put: wrap("put"), patch: wrap("patch"), delete: wrap("delete"), token: res.body.token, user: res.body.user };
  };

  const teardown = async () => {
    await mongoose.disconnect();
    await mongo.stop();
    paypal.server.close();
    fs.rmSync(uploadDir, { recursive: true, force: true });
  };

  return { app, request, as, people, paypal: paypal.state, teardown, PASSWORD };
};

const PNG = Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010806000000", "hex");
const PDF = Buffer.from("%PDF-1.4\n%test document\n");

module.exports = { setup, findSystemMongod, fakePayPal, PASSWORD, PNG, PDF };
