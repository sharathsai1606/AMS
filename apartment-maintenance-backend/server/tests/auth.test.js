const { setup, PASSWORD } = require("./helpers");

let ctx, api, outbox, User;

beforeAll(async () => {
  ctx = await setup();
  api = () => ctx.request(ctx.app);
  outbox = require("../services/mail").outbox;
  User = require("../models/User");
});
afterAll(() => ctx?.teardown());

const tokenFrom = (mail) => new URL(mail.link).searchParams.get("token");
const newUser = (over = {}) => ({
  name: "Neha Gupta", email: "neha@example.com", phone: "+91 98888 11111",
  password: PASSWORD, confirmPassword: PASSWORD, flatNumber: "B-201", role: "tenant", ...over,
});

describe("registration and verification", () => {
  it("registers an unverified account and stores only a hash of the token", async () => {
    const res = await api().post("/api/auth/register").send(newUser());
    expect(res.status).toBe(201);
    const user = await User.findOne({ email: "neha@example.com" }).select("+verificationToken +password");
    expect(user.isVerified).toBe(false);
    expect(user.password).not.toBe(PASSWORD);
    expect(user.verificationToken).not.toBe(tokenFrom(outbox.at(-1)));
  });

  it("rejects a duplicate email regardless of case", async () => {
    const res = await api().post("/api/auth/register").send(newUser({ email: "NEHA@example.com" }));
    expect(res.status).toBe(409);
  });

  it("does not allow public sign-up as admin or staff", async () => {
    for (const role of ["admin", "staff"]) {
      const res = await api().post("/api/auth/register").send(newUser({ email: `${role}x@example.com`, role }));
      expect(res.status).toBe(400);
    }
    expect(await User.countDocuments({ role: "admin" })).toBe(1);
  });

  it("rejects weak or mismatched passwords", async () => {
    const weak = await api().post("/api/auth/register").send(newUser({ email: "w@example.com", password: "short", confirmPassword: "short" }));
    const mismatch = await api().post("/api/auth/register").send(newUser({ email: "m@example.com", confirmPassword: "Different123" }));
    expect([weak.status, mismatch.status]).toEqual([400, 400]);
  });

  it("blocks login until the email is verified, then allows it", async () => {
    const creds = { email: "neha@example.com", password: PASSWORD };
    const blocked = await api().post("/api/auth/login").send(creds);
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe("EMAIL_NOT_VERIFIED");

    const verify = await api().get(`/api/auth/verify-email?token=${tokenFrom(outbox.at(-1))}`);
    expect(verify.status).toBe(200);
    const ok = await api().post("/api/auth/login").send(creds);
    expect(ok.status).toBe(200);
    expect(ok.body.user.password).toBeUndefined();
    expect(ok.headers["set-cookie"][0]).toMatch(/ams_session=.*HttpOnly/);
  });

  it("rejects an expired verification token and a missing one", async () => {
    await api().post("/api/auth/register").send(newUser({ email: "late@example.com" }));
    const token = tokenFrom(outbox.at(-1));
    await User.updateOne({ email: "late@example.com" }, { verificationTokenExpires: new Date(Date.now() - 1000) });
    expect((await api().get(`/api/auth/verify-email?token=${token}`)).status).toBe(400);
    expect((await api().get("/api/auth/verify-email")).status).toBe(400);
  });

  it("resends verification without revealing whether the account exists", async () => {
    const before = outbox.length;
    const real = await api().post("/api/auth/resend-verification").send({ email: "late@example.com" });
    const fake = await api().post("/api/auth/resend-verification").send({ email: "nobody@example.com" });
    expect(real.body).toEqual(fake.body);
    expect(outbox.length).toBe(before + 1);
    expect((await api().get(`/api/auth/verify-email?token=${tokenFrom(outbox.at(-1))}`)).status).toBe(200);
  });
});

describe("login and sessions", () => {
  it("gives the same answer for an unknown email and a wrong password", async () => {
    const wrong = await api().post("/api/auth/login").send({ email: "tenant@example.com", password: "Wrong-pass1" });
    const unknown = await api().post("/api/auth/login").send({ email: "ghost@example.com", password: "Wrong-pass1" });
    expect(wrong.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it("rejects operator injection in credentials", async () => {
    const res = await api().post("/api/auth/login").send({ email: { $ne: null }, password: PASSWORD });
    expect(res.status).toBe(400);
  });

  it("requires a session for protected routes", async () => {
    for (const url of ["/api/users/getAll", "/api/complaints", "/api/maintenance-records", "/api/dashboard", "/api/maintenance"]) {
      expect((await api().get(url)).status).toBe(401);
    }
    expect((await api().get("/api/dashboard").set("Authorization", "Bearer nonsense")).status).toBe(401);
  });

  it("reports the current session without erroring when signed out", async () => {
    const anonymous = await api().get("/api/auth/session");
    expect([anonymous.status, anonymous.body.user]).toEqual([200, null]);
    const tenant = await ctx.as("tenant@example.com");
    expect((await tenant.get("/api/auth/session")).body.user.role).toBe("tenant");
  });

  it("requires the CSRF header for cookie-authenticated writes", async () => {
    const agent = ctx.request.agent(ctx.app);
    await agent.post("/api/auth/login").send({ email: "tenant@example.com", password: PASSWORD });
    expect((await agent.get("/api/auth/me")).status).toBe(200);
    expect((await agent.patch("/api/auth/me").send({ name: "Priya S" })).status).toBe(403);
    expect((await agent.patch("/api/auth/me").set("X-Requested-With", "XMLHttpRequest").send({ name: "Priya Sharma" })).status).toBe(200);
  });

  it("ignores role changes sent with a profile update", async () => {
    const tenant = await ctx.as("tenant@example.com");
    const res = await tenant.patch("/api/auth/me").send({ name: "Priya Sharma", role: "admin", isVerified: false });
    expect(res.body.user.role).toBe("tenant");
    expect(res.body.user.isVerified).toBe(true);
  });

  it("invalidates the token on logout", async () => {
    const tenant = await ctx.as("tenant2@example.com");
    expect((await tenant.post("/api/auth/logout")).status).toBe(200);
    expect((await tenant.get("/api/auth/me")).status).toBe(401);
  });

  it("changes the password and retires older sessions", async () => {
    const old = await ctx.as("tenant3@example.com");
    const res = await old.post("/api/auth/change-password").send({ currentPassword: PASSWORD, newPassword: "Another-pass9" });
    expect(res.status).toBe(200);
    expect((await old.get("/api/auth/me")).status).toBe(401);
    await expect(ctx.as("tenant3@example.com", "Another-pass9")).resolves.toBeTruthy();
  });
});

describe("password recovery", () => {
  it("answers identically for known and unknown addresses", async () => {
    const real = await api().post("/api/auth/forgot-password").send({ email: "tenant4@example.com" });
    const fake = await api().post("/api/auth/forgot-password").send({ email: "ghost@example.com" });
    expect(real.status).toBe(200);
    expect(real.body).toEqual(fake.body);
  });

  it("resets once, then refuses to reuse the link", async () => {
    await api().post("/api/auth/forgot-password").send({ email: "tenant4@example.com" });
    const token = tokenFrom(outbox.at(-1));
    const body = { password: "Fresh-pass77", confirmPassword: "Fresh-pass77" };
    expect((await api().post(`/api/auth/reset-password/${token}`).send(body)).status).toBe(200);
    expect((await api().post(`/api/auth/reset-password/${token}`).send(body)).status).toBe(400);
    await expect(ctx.as("tenant4@example.com", "Fresh-pass77")).resolves.toBeTruthy();
  });

  it("rejects an expired reset token", async () => {
    await api().post("/api/auth/forgot-password").send({ email: "owner2@example.com" });
    const token = tokenFrom(outbox.at(-1));
    await User.updateOne({ email: "owner2@example.com" }, { resetPasswordExpires: new Date(Date.now() - 1000) });
    const res = await api().post(`/api/auth/reset-password/${token}`).send({ password: "Fresh-pass77", confirmPassword: "Fresh-pass77" });
    expect(res.status).toBe(400);
  });
});

describe("rate limiting", () => {
  it("limits repeated credential attempts", async () => {
    const app = require("../app")({ authLimit: 3 });
    const statuses = [];
    for (let i = 0; i < 5; i += 1) {
      statuses.push((await ctx.request(app).post("/api/auth/login").send({ email: "x@example.com", password: "Nope-1234" })).status);
    }
    expect(statuses).toEqual([401, 401, 401, 429, 429]);
  });
});
