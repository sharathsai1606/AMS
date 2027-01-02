const { setup } = require("./helpers");

let ctx, admin, owner, owner2, tenant, tenant2, staff;

beforeAll(async () => {
  ctx = await setup();
  [admin, owner, owner2, tenant, tenant2, staff] = await Promise.all(
    ["admin", "owner", "owner2", "tenant", "tenant2", "staff"].map((n) => ctx.as(`${n}@example.com`))
  );
});
afterAll(() => ctx?.teardown());

describe("role restrictions", () => {
  it("keeps admin endpoints away from everyone else", async () => {
    for (const client of [owner, tenant, staff]) {
      for (const url of ["/api/users", "/api/users/count", "/api/expenses", "/api/disputes", "/api/maintenance", "/api/settings/audit-log"]) {
        expect((await client.get(url)).status, url).toBe(403);
      }
      expect((await client.post("/api/maintenance-schedules/generate").send({ month: "2030-01", amount: 1, dueDate: "2030-01-05" })).status).toBe(403);
    }
  });

  it("gives residents a directory without contact details", async () => {
    const res = await owner.get("/api/users/getAll");
    expect(res.status).toBe(200);
    expect(res.body.every((u) => u.role !== "admin" && !u.email && !u.phone && !u.password)).toBe(true);
    expect(res.body.map((u) => u._id)).not.toContain(owner.user.id);
    expect((await staff.get("/api/users/getAll")).status).toBe(403);
  });

  it("shows an account with no flat nothing belonging to others", async () => {
    const User = require("../models/User");
    const bcrypt = require("bcryptjs");
    await User.create({ name: "Claimant", email: "claim@example.com", phone: "9999999999", role: "owner", flatNumber: "A-101", isVerified: true, password: await bcrypt.hash(ctx.PASSWORD, 4) });
    const claimant = await ctx.as("claim@example.com");
    expect((await claimant.get("/api/complaints")).body.complaints).toEqual([]);
    expect((await claimant.get("/api/maintenance-requests")).body.items).toEqual([]);
    expect((await claimant.get("/api/users/getAll")).status).toBe(403);
    expect((await claimant.get("/api/properties")).body.items).toEqual([]);
  });
});

describe("user management", () => {
  it("paginates, searches and filters", async () => {
    const page = await admin.get("/api/users?limit=3&page=2");
    expect(page.body.items).toHaveLength(3);
    expect(page.body.total).toBeGreaterThanOrEqual(10);
    const staffOnly = await admin.get("/api/users?role=staff&search=suresh");
    expect(staffOnly.body.items.map((u) => u.name)).toEqual(["Suresh Babu"]);
    expect((await admin.get("/api/users?search=.*(")).body.items).toEqual([]);
  });

  it("invites new users with a set-password link instead of a default password", async () => {
    const outbox = require("../services/mail").outbox;
    const res = await admin.post("/api/users").send({ name: "New Staff", email: "newstaff@example.com", phone: "9876543210", role: "staff" });
    expect(res.status).toBe(201);
    const token = new URL(outbox.at(-1).link).searchParams.get("token");
    await ctx.request(ctx.app).post(`/api/auth/reset-password/${token}`).send({ password: "Chosen-pass1", confirmPassword: "Chosen-pass1" });
    await expect(ctx.as("newstaff@example.com", "Chosen-pass1")).resolves.toBeTruthy();
  });

  it("deactivates instead of deleting, and ends the session", async () => {
    const User = require("../models/User");
    const victim = await ctx.as("tenant3@example.com");
    expect((await admin.delete(`/api/users/${victim.user.id}`)).status).toBe(200);
    expect(await User.exists({ _id: victim.user.id })).toBeTruthy();
    expect((await victim.get("/api/dashboard")).status).toBe(401);
    expect((await admin.patch(`/api/users/${victim.user.id}/status`).send({ isActive: true })).status).toBe(200);
  });

  it("protects the admin from locking themselves out", async () => {
    expect((await admin.delete(`/api/users/${admin.user.id}`)).status).toBe(400);
    expect((await admin.put(`/api/users/${admin.user.id}`).send({ role: "tenant" })).status).toBe(400);
  });

  it("refuses to change the role of an owner who still holds flats", async () => {
    expect((await admin.put(`/api/users/${owner.user.id}`).send({ role: "tenant" })).status).toBe(409);
  });
});

describe("properties and tenancies", () => {
  it("rejects a duplicate flat in the same block but allows it in another", async () => {
    expect((await admin.post("/api/properties").send({ block: "a", flatNumber: "101" })).status).toBe(409);
    expect((await admin.post("/api/properties").send({ block: "C", flatNumber: "101" })).status).toBe(201);
  });

  it("limits owners to their own flats and permitted fields", async () => {
    const mine = (await owner.get("/api/properties")).body.items;
    const theirs = (await owner2.get("/api/properties")).body.items;
    expect(mine.every((p) => String(p.owner._id) === owner.user.id)).toBe(true);
    expect((await owner.get(`/api/properties/${theirs[0]._id}`)).status).toBe(404);
    expect((await owner.put(`/api/properties/${theirs[0]._id}`).send({ monthlyRent: 1 })).status).toBe(404);
    expect((await owner.put(`/api/properties/${mine[0]._id}`).send({ monthlyMaintenance: 0 })).status).toBe(403);
    expect((await owner.put(`/api/properties/${mine[0]._id}`).send({ monthlyRent: 21000 })).status).toBe(200);
  });

  it("limits tenants to their own flat", async () => {
    const res = await tenant.get("/api/properties");
    expect(res.body.items.map((p) => p.label)).toEqual(["A-101"]);
  });

  it("keeps the original /api/tenants contract for owners only", async () => {
    const list = await owner.get("/api/tenants");
    expect(list.body.map((t) => t.flat).sort()).toEqual(["A-101", "A-102"]);
    expect((await tenant.get("/api/tenants")).status).toBe(403);
    expect((await owner2.put("/api/tenants/A-101").send({ rent: 1 })).status).toBe(404);
    const updated = await owner.put("/api/tenants/A-101").send({ rent: 19500 });
    expect(updated.body.rent).toBe(19500);
    expect((await tenant2.get(`/api/tenants/payment-details/${encodeURIComponent("Priya Sharma")}`)).status).toBe(403);
    expect((await owner.get("/api/owner/dashboard")).body.units.length).toBe(2);
  });

  it("lets a tenancy be ended and a new tenant assigned", async () => {
    const [tenancy] = (await owner.get("/api/tenancies?status=active")).body.items.filter((t) => t.property.flatNumber === "102");
    expect((await owner2.post(`/api/tenancies/${tenancy._id}/end`)).status).toBe(404);
    expect((await owner.post(`/api/tenancies/${tenancy._id}/end`)).status).toBe(200);
    const res = await owner.post("/api/tenancies").send({ propertyId: tenancy.property._id, tenantId: tenancy.tenant._id, rent: 18000 });
    expect(res.status).toBe(201);
    const conflict = await owner.post("/api/tenancies").send({ propertyId: tenancy.property._id, tenantId: tenancy.tenant._id, rent: 1 });
    expect(conflict.status).toBe(409);
  });
});

describe("notifications", () => {
  it("are private to their recipient", async () => {
    const mine = (await tenant.get("/api/notifications")).body;
    expect(mine.items.length).toBeGreaterThan(0);
    expect((await tenant2.patch(`/api/notifications/${mine.items[0]._id}/read`)).status).toBe(404);
    expect((await tenant.patch(`/api/notifications/${mine.items[0]._id}/read`)).status).toBe(200);
    await tenant.patch("/api/notifications/read-all");
    expect((await tenant.get("/api/notifications/unread-count")).body.unread).toBe(0);
  });

  it("are not duplicated by repeated reminder runs", async () => {
    const Notification = require("../models/Notification");
    const { runReminders } = require("../services/reminders");
    await runReminders();
    const first = await Notification.countDocuments();
    await runReminders();
    expect(await Notification.countDocuments()).toBe(first);
  });
});
