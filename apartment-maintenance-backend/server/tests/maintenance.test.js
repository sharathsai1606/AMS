const { setup, PNG } = require("./helpers");

let ctx, admin, owner, owner2, tenant, tenant2, staff, staff2;

beforeAll(async () => {
  ctx = await setup();
  [admin, owner, owner2, tenant, tenant2, staff, staff2] = await Promise.all(
    ["admin", "owner", "owner2", "tenant", "tenant2", "staff", "staff2"].map((n) => ctx.as(`${n}@example.com`))
  );
});
afterAll(() => ctx?.teardown());

describe("maintenance fees", () => {
  const body = { month: "March 2031", amount: 3000, dueDate: "2031-03-10" };

  it("generates one record per owned flat and never duplicates them", async () => {
    const created = await admin.post("/api/maintenance-schedules/generate").send(body);
    expect(created.status).toBe(201);
    expect(created.body.created).toBe(6);
    const again = await admin.post("/api/maintenance-schedules/generate").send({ ...body, month: "2031-03" });
    expect(again.status).toBe(200);
    expect(again.body.created).toBe(0);
    expect((await admin.post("/api/maintenance-schedules/generate").send({ ...body, amount: 1 })).status).toBe(409);
    const records = await admin.get("/api/maintenance-records?period=2031-03");
    expect(records.body).toHaveLength(6);
  });

  it("shows owners only their own records, whatever ownerId they send", async () => {
    const mine = await owner.get(`/api/maintenance-records?ownerId=${owner.user.id}`);
    expect(mine.status).toBe(200);
    expect(mine.body.every((r) => r.ownerId === owner.user.id && r.scheduleId.month)).toBe(true);
    expect((await owner.get("/api/maintenance-records")).body).toHaveLength(mine.body.length);
    expect((await owner.get(`/api/maintenance-records?ownerId=${owner2.user.id}`)).status).toBe(403);
    expect((await tenant.get("/api/maintenance-records")).status).toBe(403);
  });

  it("marks a record paid once and keeps totals correct", async () => {
    const before = (await admin.get("/api/maintenance-records/summary")).body;
    const [record] = (await admin.get("/api/maintenance-records?period=2031-03&status=unpaid")).body;
    expect((await owner.put(`/api/maintenance-records/${record._id}/mark-paid`)).status).toBe(403);
    expect((await admin.put(`/api/maintenance-records/${record._id}/mark-paid`).send({ reference: "TEST-REF-9001" })).status).toBe(200);
    expect((await admin.put(`/api/maintenance-records/${record._id}/mark-paid`)).status).toBe(409);
    const after = (await admin.get("/api/maintenance-records/summary")).body;
    expect(after.paid).toBe(before.paid + 3000);
    expect(after.outstanding).toBe(before.outstanding - 3000);
    const ledger = await admin.get("/api/payments?type=maintenance&search=TEST-REF-9001");
    expect(ledger.body.total).toBe(1);
    const dash = (await admin.get("/api/dashboard")).body.stats;
    expect(dash.maintenanceCollected).toBe(after.paid);
    expect(dash.maintenanceOutstanding).toBe(after.outstanding);
  });

  it("exports a CSV report", async () => {
    const res = await admin.get("/api/maintenance-records/export?period=2031-03");
    expect(res.headers["content-type"]).toContain("text/csv");
    expect(res.text.split("\r\n")).toHaveLength(7);
    expect(require("../utils/csv").cell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
  });

  it("retires the unauthenticated write path of the old maintenance API", async () => {
    expect((await tenant.post("/api/maintenance").send({})).status).toBe(403);
    expect((await admin.post("/api/maintenance").send({})).status).toBe(410);
  });
});

describe("maintenance requests", () => {
  let id;
  const act = (client, action, body) => client.post(`/api/maintenance-requests/${id}/${action}`).send(body);

  it("is submitted with images and an SLA", async () => {
    const res = await tenant.post("/api/maintenance-requests").field("category", "Plumbing").field("title", "Burst pipe")
      .field("description", "Under the sink").field("priority", "Urgent").attach("images", PNG, "pipe.png");
    expect(res.status).toBe(201);
    id = res.body.request._id;
    expect(res.body.request).toMatchObject({ status: "Submitted", slaHours: 24, flatNumber: "A-101", overdue: false });
    expect(res.body.request.attachments).toHaveLength(1);
    const note = await admin.get("/api/notifications?unread=yes");
    expect(note.body.items.some((n) => n.relatedEntityId === id)).toBe(true);
  });

  it("is hidden from unrelated users", async () => {
    for (const client of [tenant2, owner2, staff]) {
      expect((await client.get(`/api/maintenance-requests/${id}`)).status).toBe(404);
    }
    expect((await owner.get(`/api/maintenance-requests/${id}`)).status).toBe(200);
  });

  it("follows the workflow and blocks skipping steps", async () => {
    expect((await act(tenant, "assign", { assigneeId: staff.user.id })).status).toBe(403);
    expect((await act(admin, "review")).body.request.status).toBe("Under Review");
    expect((await act(admin, "assign", { assigneeId: tenant2.user.id })).status).toBe(400);
    expect((await act(admin, "assign", { assigneeId: staff.user.id })).body.request.status).toBe("Assigned");
    expect((await act(staff, "resolve", { notes: "too soon" })).status).toBe(403);
    expect((await act(staff2, "accept")).status).toBe(404);
    expect((await act(staff, "accept")).status).toBe(200);
    expect((await act(staff, "start")).body.request.status).toBe("In Progress");
    expect((await act(staff, "notes", { text: "Replacing the joint" })).status).toBe(200);
    const upload = await staff.post(`/api/maintenance-requests/${id}/images`).attach("images", PNG, "done.png");
    expect(upload.body.request.completionImages).toHaveLength(1);
    const resolved = await act(staff, "resolve", { notes: "Joint replaced" });
    expect(resolved.body.request).toMatchObject({ status: "Resolved", metSla: true, resolutionNotes: "Joint replaced" });
  });

  it("can be reopened by the resident and then confirmed", async () => {
    const reopened = await act(tenant, "reopen", { reason: "Still dripping" });
    expect(reopened.body.request).toMatchObject({ status: "Assigned", reopenCount: 1 });
    await act(staff, "start");
    await act(staff, "resolve", { notes: "Resealed" });
    const closed = await act(tenant, "close");
    expect(closed.body.request.status).toBe("Closed");
    expect(closed.body.request.timeline.length).toBeGreaterThan(8);
  });

  it("tracks overdue work and escalation", async () => {
    const Request = require("../models/MaintenanceRequest");
    const res = await tenant.post("/api/maintenance-requests").send({ category: "Lift", title: "Lift stuck", description: "Ground floor" });
    id = res.body.request._id;
    await Request.collection.updateOne({ title: "Lift stuck" }, { $set: { expectedResolutionAt: new Date(Date.now() - 3600000) } });
    const overdue = await admin.get("/api/maintenance-requests?overdue=yes&search=Lift stuck");
    expect(overdue.body.items[0].overdue).toBe(true);
    expect((await act(admin, "escalate", { reason: "No response" })).body.request.priority).toBe("Urgent");
  });
});

describe("expenses and dashboards", () => {
  it("records, filters, reports and voids expenses", async () => {
    const created = await admin.post("/api/expenses").field("title", "Roof repair").field("category", "Repairs")
      .field("amount", "12500").field("expenseDate", "2019-03-03").attach("receipt", PNG, "bill.png");
    expect(created.status).toBe(201);
    const list = await admin.get("/api/expenses?from=2019-03-01&to=2019-03-31");
    expect(list.body.totalAmount).toBe(12500);
    expect(list.body.byCategory).toEqual([{ category: "Repairs", amount: 12500 }]);
    // Members may check the bill behind an expense; anyone else may not.
    expect((await tenant.get(`/api/documents/${created.body.expense.receipt}/download`)).status).toBe(200);
    expect((await staff.get(`/api/documents/${created.body.expense.receipt}/download`)).status).toBe(404);
    expect((await admin.delete(`/api/expenses/${created.body.expense._id}`).send({ reason: "Duplicate" })).status).toBe(200);
    expect((await admin.get("/api/expenses?from=2019-03-01&to=2019-03-31")).body.totalAmount).toBe(0);
    expect(await require("../models/Expense").countDocuments({ title: "Roof repair" })).toBe(1);
  });

  it("builds every role's dashboard from records", async () => {
    const stats = async (c) => (await c.get("/api/dashboard")).body.stats;
    expect(await stats(admin)).toMatchObject({ totalFlats: 7, totalOwners: 3, totalTenants: 4, occupiedFlats: 5, vacantFlats: 2 });
    expect(await stats(owner)).toMatchObject({ ownedFlats: 2, occupiedFlats: 2, activeTenants: 2 });
    expect(await stats(tenant2)).toMatchObject({ flat: "A-102", pendingMonths: 1 });
    expect(await stats(staff)).toHaveProperty("assigned");
  });
});
