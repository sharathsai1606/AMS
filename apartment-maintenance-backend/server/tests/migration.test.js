const { setup } = require("./helpers");

let ctx;
beforeAll(async () => {
  ctx = await setup({ seed: false });
});
afterAll(() => ctx?.teardown());

describe("migrating data from the first version", () => {
  it("previews without writing, then links owners, tenants and charges", async () => {
    const mongoose = require("mongoose");
    const User = require("../models/User");
    const migrate = require("../scripts/migrate");
    const db = mongoose.connection.db;
    const base = { phone: "1", password: "x", isVerified: true };
    const { insertedIds } = await db.collection("users").insertMany([
      { ...base, name: "Old Owner", email: "o@example.com", role: "owner", flatNumber: "A101, A102" },
      { ...base, name: "Old Tenant", email: "t@example.com", role: "tenant", flatNumber: "A101" },
      { ...base, name: "Unmatched Tenant", email: "u@example.com", role: "tenant", flatNumber: "A102" },
    ]);
    await db.collection("tenantpayments").insertOne({ name: "Old Tenant", flat: "A101", rent: 9000, dueDate: new Date("2025-08-07"), ownerId: insertedIds[0] });
    const schedule = await db.collection("maintenanceschedules").insertOne({ month: "August 2025", amount: 1200, dueDate: new Date("2025-08-10") });
    await db.collection("maintenancerecords").insertOne({ scheduleId: schedule.insertedId, flatNumber: "A101", ownerId: insertedIds[0], paid: false });

    const quiet = () => {};
    const preview = await migrate({ apply: false, log: quiet });
    expect(preview.propertiesCreated).toBe(2);
    expect(await db.collection("properties").countDocuments()).toBe(0);

    const applied = await migrate({ apply: true, log: quiet });
    expect(applied).toMatchObject({ propertiesCreated: 2, tenanciesCreated: 1, schedulesUpdated: 1, recordsUpdated: 1 });
    expect((await db.collection("tenancies").findOne()).dueDay).toBe(7);
    expect((await db.collection("maintenancerecords").findOne()).amount).toBe(1200);
    expect((await User.findById(insertedIds[0])).flatNumber).toBe("A101, A102");

    // Nobody could match this tenant to a tenancy, so what they typed is kept.
    expect((await User.findOne({ email: "u@example.com" })).flatNumber).toBe("A102");

    const second = await migrate({ apply: true, log: quiet });
    expect(second).toMatchObject({ propertiesCreated: 0, tenanciesCreated: 0, schedulesUpdated: 0, recordsUpdated: 0 });
  });
});
