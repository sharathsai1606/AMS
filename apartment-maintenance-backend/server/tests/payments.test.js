const { setup, PDF } = require("./helpers");

let ctx, admin, owner, owner2, tenant, tenant2;
const Payment = () => require("../models/Payment");

beforeAll(async () => {
  ctx = await setup();
  [admin, owner, owner2, tenant, tenant2] = await Promise.all(
    ["admin", "owner", "owner2", "tenant2", "tenant3"].map((n) => ctx.as(`${n}@example.com`))
  );
});
afterAll(() => ctx?.teardown());

describe("rent payments through PayPal", () => {
  let orderID;

  it("creates an order for the amount the server calculates", async () => {
    const res = await tenant.post("/api/paypal/create-order").send({ amount: "0.01" });
    expect(res.status).toBe(201);
    orderID = res.body.orderID;
    const payment = await Payment().findOne({ orderId: orderID });
    expect(payment.amount).toBe(19000);
    expect(ctx.paypal.orders.get(orderID)).toEqual({ currency_code: "USD", value: (19000 / 83).toFixed(2) });
  });

  it("reuses the open order instead of creating another", async () => {
    expect((await tenant.post("/api/paypal/create-order").send({})).body.orderID).toBe(orderID);
  });

  it("only lets the paying tenant capture it", async () => {
    expect((await tenant2.post("/api/paypal/capture-order").send({ orderID })).status).toBe(404);
    expect((await owner.post("/api/paypal/capture-order").send({ orderID })).status).toBe(403);
    expect((await ctx.request(ctx.app).post("/api/paypal/create-order")).status).toBe(401);
  });

  it("captures once and is safe to repeat", async () => {
    const first = await tenant.post("/api/paypal/capture-order").send({ orderID });
    expect(first.body.payment).toMatchObject({ status: "completed", captureId: `CAP-${orderID}` });
    const calls = ctx.paypal.calls.length;
    const again = await tenant.post("/api/paypal/capture-order").send({ orderID });
    expect(again.status).toBe(200);
    expect(ctx.paypal.calls.length).toBe(calls);
    expect(await Payment().countDocuments({ orderId: orderID })).toBe(1);
    expect((await tenant.post("/api/paypal/create-order").send({})).status).toBe(409);
  });

  it("issues a receipt to those entitled to it", async () => {
    const id = (await Payment().findOne({ orderId: orderID }))._id;
    for (const client of [tenant, owner, admin]) {
      const res = await client.get(`/api/payments/${id}/receipt`);
      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toBe("application/pdf");
    }
    expect((await tenant2.get(`/api/payments/${id}/receipt`)).status).toBe(404);
    expect((await owner2.get(`/api/payments/${id}/receipt`)).status).toBe(404);
  });

  it("records a declined payment as failed, never as paid", async () => {
    const { orderID: id } = (await tenant2.post("/api/paypal/create-order").send({})).body;
    ctx.paypal.nextCapture = "DECLINE";
    expect((await tenant2.post("/api/paypal/capture-order").send({ orderID: id })).status).toBe(502);
    expect((await Payment().findOne({ orderId: id })).status).toBe("failed");
  });

  it("does not accept a capture for a different amount", async () => {
    const { orderID: id } = (await tenant2.post("/api/paypal/create-order").send({})).body;
    ctx.paypal.nextCapture = "WRONG_AMOUNT";
    expect((await tenant2.post("/api/paypal/capture-order").send({ orderID: id })).status).toBe(402);
    expect((await Payment().findOne({ orderId: id })).status).toBe("failed");
    ctx.paypal.nextCapture = "COMPLETED";
  });

  it("scopes payment history and owner summaries", async () => {
    const mine = (await tenant.get("/api/payments")).body.items;
    expect(mine.every((p) => p.payer._id === tenant.user.id)).toBe(true);
    const theirs = (await owner2.get("/api/payments?type=rent")).body.items;
    expect(theirs.some((p) => p.owner?.name === "Ravi Kumar")).toBe(false);
    const summary = (await owner.get("/api/payments/owner-summary")).body;
    expect(summary.months).toHaveLength(12);
    expect(summary.tenants.find((t) => t.flat === "A-102").pending).toBe(0);
    const schedule = (await tenant2.get("/api/payments/rent-schedule")).body;
    expect(schedule.months.filter((m) => m.status !== "paid")).toHaveLength(2);
  });
});

describe("documents", () => {
  it("shares agreements only with the two sides of the tenancy", async () => {
    const res = await tenant.post("/api/documents").field("category", "rental_agreement").field("title", "Lease 2031").attach("file", PDF, "lease.pdf");
    expect(res.status).toBe(201);
    const url = `/api/documents/${res.body.document._id}/download`;
    for (const client of [tenant, owner, admin]) expect((await client.get(url)).status).toBe(200);
    for (const client of [tenant2, owner2]) expect((await client.get(url)).status).toBe(404);
    expect((await ctx.request(ctx.app).get(url)).status).toBe(401);
    const list = (await owner.get("/api/documents")).body.items;
    expect(list[0].title).toBe("Lease 2031");
    expect(list[0].storedName).toBeUndefined();
    expect((await owner.delete(`/api/documents/${res.body.document._id}`)).status).toBe(403);
    expect((await tenant.delete(`/api/documents/${res.body.document._id}`)).status).toBe(200);
    expect((await tenant.get(url)).status).toBe(404);
  });

  it("rejects disallowed content", async () => {
    const res = await tenant.post("/api/documents").field("category", "tenant_document").attach("file", Buffer.from("MZ executable here"), "id.pdf");
    expect(res.status).toBe(400);
  });
});
