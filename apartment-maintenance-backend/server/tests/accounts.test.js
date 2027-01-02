const { setup, PNG } = require("./helpers");

let ctx, env, admin, owner, owner2, tenant, outsider;

beforeAll(async () => {
  ctx = await setup();
  env = require("../config/env");
  [admin, owner, owner2, tenant] = await Promise.all(
    ["admin", "owner", "owner2", "tenant"].map((n) => ctx.as(`${n}@example.com`))
  );
  // A resident account that has no flat yet.
  const User = require("../models/User");
  const bcrypt = require("bcryptjs");
  await User.create({ name: "No Flat", email: "noflat@example.com", phone: "+91 90000 11111", role: "tenant", isVerified: true, password: await bcrypt.hash(ctx.PASSWORD, 4) });
  outsider = await ctx.as("noflat@example.com");
});
afterAll(() => ctx?.teardown());

const book = async (client = admin, period = "") => (await client.get(`/api/accounts${period ? `?period=${period}` : ""}`)).body;
const record = async (query) => (await admin.get(`/api/maintenance-records?${query}`)).body;
const generate = (body) => admin.post("/api/maintenance-schedules/generate").send({ amount: 3000, dueDate: "2031-03-10", month: "2031-03", ...body });

describe("the accounts", () => {
  it("adds up: opening + received - spent, month by month", async () => {
    const data = await book();
    expect(data.opening.amount).toBe(250000);
    expect(data.balance).toBe(250000 + data.totals.received - data.totals.spent);
    for (const [i, m] of data.months.entries()) {
      expect(m.closing).toBeCloseTo(m.opening + m.received - m.spent, 2);
      if (i) expect(m.opening).toBe(data.months[i - 1].closing);
    }
    expect(data.months.at(-1).closing).toBe(data.balance);
    for (const client of [owner, tenant]) expect((await book(client)).balance).toBe(data.balance);
    expect((await admin.get("/api/dashboard")).body.stats.balance).toBe(data.balance);
    expect((await tenant.get("/api/dashboard")).body.stats.balance).toBe(data.balance);
  });

  it("is closed to anyone who is not a member with a flat", async () => {
    expect((await outsider.get("/api/accounts")).status).toBe(403);
    expect((await outsider.get("/api/accounts/statement")).status).toBe(403);
    expect((await ctx.request(ctx.app).get("/api/accounts")).status).toBe(401);
    expect((await owner.put("/api/accounts/opening").send({ amount: 1, date: "2025-01-01", reason: "x" })).status).toBe(403);
    expect((await tenant.post("/api/accounts/income").send({ title: "x", amount: 1, incomeDate: "2025-01-01" })).status).toBe(403);
    expect((await tenant.get("/api/settings")).body.settings.opening).toBeUndefined();
  });

  it("records other income, and removes it without erasing it", async () => {
    const before = (await book()).balance;
    const res = await admin.post("/api/accounts/income").send({ title: "Bank interest", amount: 412.5, incomeDate: new Date().toISOString().slice(0, 10) });
    expect(res.status).toBe(201);
    expect((await book()).balance).toBe(before + 412.5);
    expect((await admin.delete(`/api/accounts/income/${res.body.income._id}`).send({})).status).toBe(400);
    expect((await admin.delete(`/api/accounts/income/${res.body.income._id}`).send({ reason: "Entered twice" })).status).toBe(200);
    const after = await book(owner);
    expect(after.balance).toBe(before);
    expect(after.entries.find((e) => e.title === "Bank interest").cancelled).toBe("Entered twice");
  });

  it("shows members each expense with its bill and any earlier amount", async () => {
    const before = (await book()).balance;
    const day = new Date().toISOString().slice(0, 10);
    const created = await admin.post("/api/expenses").field("title", "Pump repair").field("category", "Repairs")
      .field("amount", "1500").field("expenseDate", day).attach("receipt", PNG, "bill.png");
    await admin.put(`/api/expenses/${created.body.expense._id}`).send({ amount: 1800 });
    const data = await book(tenant);
    const entry = data.entries.find((e) => e.title === "Pump repair");
    expect(entry).toMatchObject({ out: 1800, was: 1500 });
    expect(data.balance).toBe(before - 1800);
    expect((await tenant.get(`/api/documents/${entry.receipt._id}/download`)).status).toBe(200);
    expect((await outsider.get(`/api/documents/${entry.receipt._id}/download`)).status).toBe(404);
  });

  it("changes the opening balance only with a reason and never into the future", async () => {
    const opening = (await book()).opening;
    const day = opening.date.slice(0, 10);
    expect((await admin.put("/api/accounts/opening").send({ amount: 200000, date: day })).status).toBe(400);
    expect((await admin.put("/api/accounts/opening").send({ amount: 200000, date: "2099-01-01", reason: "x" })).status).toBe(400);
    const before = (await book()).balance;
    expect((await admin.put("/api/accounts/opening").send({ amount: 200000, date: day, reason: "Recounted cash" })).status).toBe(200);
    expect((await book()).balance).toBe(before - 50000);
  });

  it("does not count entries dated before the opening date", async () => {
    const before = await book();
    const created = await admin.post("/api/expenses").field("title", "Old bill").field("category", "Other")
      .field("amount", "999").field("expenseDate", "2001-01-01");
    expect(created.status).toBe(201);
    const after = await book();
    expect(after.balance).toBe(before.balance);
    expect(after.beforeOpening).toBe(before.beforeOpening + 1);
  });

  it("gives members a monthly statement as PDF and CSV", async () => {
    const pdf = await tenant.get("/api/accounts/statement");
    expect(pdf.headers["content-type"]).toContain("application/pdf");
    const csv = await owner.get("/api/accounts/statement?format=csv");
    expect(csv.text.split("\r\n")[0]).toContain("Balance (INR)");
    expect(csv.text).toContain("Pump repair");
  });
});

describe("charges", () => {
  let flat;

  it("takes a part payment, refuses too much, and shows who paid what", async () => {
    await generate({});
    [flat] = await record(`period=2031-03&ownerId=${owner.user.id}`);
    const before = (await book()).balance;
    const pay = (body) => admin.put(`/api/maintenance-records/${flat._id}/mark-paid`).send({ method: "upi", ...body });

    const part = await pay({ amount: 1000, reference: "UPI-PART-1" });
    expect(part.status).toBe(200);
    expect((await record(`period=2031-03&ownerId=${owner.user.id}`)).find((r) => r._id === flat._id))
      .toMatchObject({ paidAmount: 1000, balance: 2000, status: "Part paid", paid: false });
    expect((await pay({ amount: 2001 })).status).toBe(400);
    expect((await pay({ amount: 2000, reference: "UPI-PART-2" })).body.record.paid).toBe(true);
    expect((await pay({})).status).toBe(409);
    expect((await book()).balance).toBe(before + 3000);

    // The reference is visible to the committee and the payer, not to other flats.
    const ref = async (client) => (await book(client)).entries.find((e) => e.flat === flat.flatNumber && e.in === 1000).reference;
    expect(await ref(admin)).toBe("UPI-PART-1");
    expect(await ref(owner)).toBe("UPI-PART-1");
    expect(await ref(owner2)).toBe("");
  });

  it("reverses a wrong entry, keeping it on record", async () => {
    const [current] = await record(`period=2031-03&ownerId=${owner.user.id}`).then((rows) => rows.filter((r) => r._id === flat._id));
    const payment = current.payments.find((p) => p.amount === 2000);
    const before = (await book()).balance;
    expect((await owner.post(`/api/payments/${payment._id}/reverse`).send({ reason: "no" })).status).toBe(403);
    expect((await admin.post(`/api/payments/${payment._id}/reverse`).send({})).status).toBe(400);
    expect((await admin.post(`/api/payments/${payment._id}/reverse`).send({ reason: "Wrong flat" })).status).toBe(200);
    expect((await admin.post(`/api/payments/${payment._id}/reverse`).send({ reason: "Again" })).status).toBe(409);

    const data = await book(owner2, "2031-03");
    const { entries } = await book(owner2);
    expect(data.balance).toBe(before - 2000);
    expect(entries.find((e) => e.cancelled === "Wrong flat")).toMatchObject({ in: 2000 });
    expect(data.flats.find((f) => f._id === flat._id)).toMatchObject({ paid: 1000, balance: 2000, status: "Part paid" });
  });

  it("adjusts one flat, with a reason, and never below what was paid", async () => {
    const put = (id, body) => admin.put(`/api/maintenance-records/${id}/amount`).send(body);
    expect((await put(flat._id, { amount: 500, reason: "x" })).status).toBe(400);
    expect((await put(flat._id, { amount: 2000 })).status).toBe(400);
    expect((await put(flat._id, { amount: 1000, reason: "Flat was empty" })).body.record.paid).toBe(true);

    const other = (await record("period=2031-03&status=unpaid"))[0];
    await put(other._id, { amount: 0, reason: "Committee member waiver" });
    const waived = (await record("period=2031-03")).find((r) => r._id === other._id);
    expect(waived).toMatchObject({ status: "Waived", balance: 0 });
    expect(waived.adjustments).toMatchObject([{ from: 3000, to: 0, reason: "Committee member waiver" }]);
  });

  it("changes the month's amount for flats on the common amount only", async () => {
    const schedule = (await admin.get("/api/maintenance-schedules")).body.items.find((s) => s.period === "2031-03");
    const res = await admin.put(`/api/maintenance-schedules/${schedule._id}/amount`).send({ amount: 3200, reason: "Watchman raise" });
    expect(res.status).toBe(200);
    expect(res.body.skipped).toHaveLength(2);
    const rows = await record("period=2031-03");
    expect(rows.filter((r) => r.amount === 3200)).toHaveLength(res.body.changed);
    expect(rows.map((r) => r.amount).sort()[0]).toBe(0);
  });

  it("raises a one-off collection beside the month's charge", async () => {
    const res = await generate({ kind: "special", title: "Lift repair", amount: 1250 });
    expect(res.status).toBe(201);
    expect(res.body.created).toBe(6);
    expect((await generate({ kind: "special", title: "Lift repair", amount: 1250 })).body.created).toBe(0);
    expect((await generate({ kind: "special", amount: 5 })).status).toBe(400);
    const march = await book(owner, "2031-03");
    expect(march.flats.filter((f) => f.title === "Lift repair")).toHaveLength(6);
  });

  it("totals each flat's dues across months", async () => {
    const data = await book(owner, "2031-05");
    const all = await record("");
    const expected = all.filter((r) => r.scheduleId.month !== "June 2031").reduce((s, r) => s + r.balance, 0);
    expect(data.due).toBeCloseTo(expected, 2);
    expect(data.dues.some((d) => d.charges.length > 1)).toBe(true);
  });

  it("refuses future or mistyped dates, and amounts finer than a paisa", async () => {
    const add = (body) => admin.post("/api/accounts/income").send({ title: "x", amount: 10, incomeDate: "2026-01-02", ...body });
    expect((await add({ incomeDate: "2072-01-02" })).status).toBe(400);
    expect((await add({ incomeDate: "0202-01-02" })).status).toBe(400);
    expect((await add({ amount: 0.001 })).status).toBe(400);
  });

  it("says when an entry is dated before the opening balance", async () => {
    const res = await admin.post("/api/accounts/income").send({ title: "Old interest", amount: 10, incomeDate: "2001-01-02" });
    expect(res.status).toBe(201);
    expect(res.body.note).toMatch(/balance does not change/);
  });

  it("never reads a blank amount as a waiver", async () => {
    const [row] = (await record("")).filter((r) => r.balance > 0);
    for (const amount of ["", null, true]) {
      const res = await admin.put(`/api/maintenance-records/${row._id}/amount`).send({ amount, reason: "x" });
      expect(res.status).toBe(400);
    }
  });

  it("bills a one-off collection once even when submitted twice together", async () => {
    const send = () => admin.post("/api/maintenance-schedules/generate").send({ month: "2033-01", amount: 100, dueDate: "2033-01-20", kind: "special", title: "Gate repair" });
    const results = await Promise.all([send(), send()]);
    expect(results.every((r) => r.status < 500)).toBe(true);
    const bills = (await record("")).filter((r) => r.scheduleId.month === "Gate repair");
    expect(new Set(bills.map((r) => r.flatNumber)).size).toBe(bills.length);
  });

  it("sets the common amount for future months", async () => {
    expect((await owner.put("/api/maintenance-schedules/default-amount").send({ amount: 1 })).status).toBe(403);
    expect((await admin.put("/api/maintenance-schedules/default-amount").send({ amount: 3300 })).status).toBe(200);
    expect((await admin.get("/api/settings")).body.settings.defaultMaintenanceAmount).toBe(3300);
  });

  it("puts a late-night payment in the Indian month it happened", async () => {
    const { periodOf, dayOf } = require("../utils/dates");
    // 1:30 am on 1 March in India is still February in UTC.
    expect(periodOf("2031-02-28T20:00:00Z")).toBe("2031-03");
    expect(dayOf("2031-03-01T00:00:00Z")).toBe("2031-03-01");
  });
});

describe("members only", () => {
  it("closes public sign-up", async () => {
    env.features.publicSignup = false;
    const body = { name: "Stranger", email: "stranger@example.com", phone: "+91 98888 11111", password: ctx.PASSWORD, flatNumber: "A-101", role: "owner" };
    expect((await ctx.request(ctx.app).post("/api/auth/register").send(body)).status).toBe(403);
    expect((await ctx.request(ctx.app).post("/api/auth/check-email").send({ email: "admin@example.com" })).status).toBe(403);
    expect((await ctx.request(ctx.app).get("/api/auth/session")).body.features.publicSignup).toBe(false);
    env.features.publicSignup = true;
  });

  it("switches staff accounts and online rent off", async () => {
    const staff = await ctx.as("staff@example.com");
    env.features.staff = false;
    env.features.rent = false;
    expect((await staff.get("/api/dashboard")).status).toBe(401);
    expect((await ctx.request(ctx.app).post("/api/auth/login").send({ email: "staff@example.com", password: ctx.PASSWORD })).status).toBe(403);
    const invite = await admin.post("/api/users").send({ name: "New Staff", email: "ns@example.com", phone: "+91 90000 22222", role: "staff" });
    expect(invite.status).toBe(400);
    expect((await tenant.get("/api/paypal/config")).status).toBe(404);
    env.features.staff = true;
    env.features.rent = true;
  });

  it("lets a committee member own a flat with the same login", async () => {
    const flats = (await admin.get("/api/properties?limit=100")).body.items;
    const vacant = flats.find((p) => !p.owner);
    expect((await admin.put(`/api/properties/${vacant._id}`).send({ owner: admin.user.id })).status).toBe(200);
    await generate({ month: "2031-05", dueDate: "2031-05-10" });
    const mine = await record(`period=2031-05&ownerId=${admin.user.id}`);
    expect(mine.map((r) => r.flatNumber)).toEqual([vacant.label]);
  });

  it("does not report an account that failed to save as created", async () => {
    const User = require("../models/User");
    const save = vi.spyOn(User.prototype, "save").mockRejectedValueOnce(new Error("database unavailable"));
    const res = await ctx.request(ctx.app).post("/api/auth/register")
      .send({ name: "Lost User", email: "lost@example.com", phone: "+91 98888 33333", password: ctx.PASSWORD, flatNumber: "A-101" });
    save.mockRestore();
    expect(res.status).toBe(500);
    expect(await User.countDocuments({ email: "lost@example.com" })).toBe(0);
  });
});
