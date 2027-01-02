const { setup, PNG } = require("./helpers");

let ctx, admin, owner, owner2, tenant, tenant2, staff, first, second;

beforeAll(async () => {
  ctx = await setup();
  [admin, owner, owner2, tenant, tenant2, staff] = await Promise.all(
    ["admin", "owner", "owner2", "tenant", "tenant2", "staff"].map((n) => ctx.as(`${n}@example.com`))
  );
});
afterAll(() => ctx?.teardown());

describe("complaints", () => {
  it("creates complaints with attachments against the tenant's own flat", async () => {
    const res = await tenant.post("/api/complaints/raise").field("title", "Door lock broken").field("description", "Main door")
      .field("flatNumber", "B-999").field("status", "Resolved").attach("image", PNG, "lock.png");
    expect(res.status).toBe(201);
    first = res.body.complaint;
    expect(first.flatNumber).toBe("A-101");
    expect(first.status).toBe("Pending");
    expect(first.attachments).toHaveLength(1);
    second = (await tenant.post("/api/complaints/raise").send({ title: "Window jammed", description: "Bedroom" })).body.complaint;
  });

  it("rejects a file that only pretends to be an image", async () => {
    const res = await tenant.post("/api/complaints/raise").field("title", "x").field("description", "y")
      .attach("image", Buffer.from("<script>alert(1)</script>"), { filename: "a.png", contentType: "image/png" });
    expect(res.status).toBe(400);
  });

  it("edits exactly the complaint with that id, not others for the flat", async () => {
    const res = await tenant.patch(`/api/complaints/${second._id}`).send({ title: "Window still jammed", priority: "High" });
    expect(res.status).toBe(200);
    expect((await tenant.get(`/api/complaints/${first._id}`)).body.complaint.title).toBe("Door lock broken");
    expect((await tenant.get(`/api/complaints/${second._id}`)).body.complaint.title).toBe("Window still jammed");
  });

  it("does not let anyone else read or edit it", async () => {
    expect((await tenant2.get(`/api/complaints/${first._id}`)).status).toBe(404);
    expect((await tenant2.patch(`/api/complaints/${first._id}`).send({ title: "hijack" })).status).toBe(404);
    expect((await owner2.get(`/api/complaints/${first._id}`)).status).toBe(404);
    expect((await owner.patch(`/api/complaints/${first._id}`).send({ title: "hijack" })).status).toBe(403);
    expect((await tenant2.get(`/api/documents/${first.attachments[0]._id}/download`)).status).toBe(404);
    expect((await owner.get(`/api/documents/${first.attachments[0]._id}/download`)).status).toBe(200);
  });

  it("lets the flat owner respond and forward once", async () => {
    expect((await owner.post(`/api/complaints/${first._id}/forward`).send({ text: "Will check today" })).status).toBe(200);
    expect((await owner2.put(`/api/complaints/${first._id}/forward`).send({})).status).toBe(404);
    expect((await owner.put(`/api/complaints/${first._id}/forward`).send({ forwardComment: "Please help" })).status).toBe(200);
    expect((await owner.put(`/api/complaints/${first._id}/forward`).send({})).status).toBe(409);
    const forwarded = await admin.get("/api/complaints/admin/forwarded");
    expect(forwarded.body.complaints.map((c) => c._id)).toContain(first._id);
  });

  it("assigns, takes comments and asks the tenant to confirm", async () => {
    const assignee = staff.user.id;
    expect((await owner.put(`/api/complaints/${first._id}/assign`).send({ assigneeId: assignee })).status).toBe(403);
    expect((await admin.put(`/api/complaints/${first._id}/assign`).send({ assigneeId: assignee })).body.complaint.status).toBe("Assigned");
    expect((await staff.post(`/api/complaints/${first._id}/comment`).send({ text: "Visiting at 5" })).status).toBe(200);

    const no = await tenant.patch(`/api/complaints/${first._id}/tenant-resolution`).send({ tenantResolution: "no" });
    expect(no.body.complaint.status).toBe("In Progress");
    const yes = await tenant.patch(`/api/complaints/${first._id}/tenant-resolution`).send({ tenantResolution: "yes" });
    expect(yes.body.complaint.status).toBe("Resolved");
  });

  it("refuses edits to a resolved complaint", async () => {
    const res = await tenant.patch(`/api/complaints/${first._id}`).send({ title: "late edit" });
    expect(res.status).toBe(400);
  });

  it("only lets the admin set arbitrary statuses", async () => {
    expect((await tenant.put(`/api/complaints/${second._id}/status`).send({ status: "Resolved" })).status).toBe(403);
    expect((await owner.put(`/api/complaints/${second._id}/status`).send({ status: "Resolved" })).status).toBe(403);
    expect((await admin.put(`/api/complaints/${second._id}/status`).send({ status: "Closed" })).status).toBe(200);
  });
});

describe("disputes", () => {
  let dispute, against;

  it("creates a dispute against an eligible resident", async () => {
    against = tenant2.user;
    const res = await owner.post("/api/disputes").send({ description: "Noise after midnight", against: against.id });
    expect(res.status).toBe(201);
    dispute = res.body.dispute;
    expect(dispute.against.name).toBe("Arjun Nair");
  });

  it("rejects self, admin, staff and unknown targets", async () => {
    for (const target of [owner.user.id, admin.user.id, staff.user.id, "64b000000000000000000000"]) {
      const res = await owner.post("/api/disputes").send({ description: "x", against: target });
      expect(res.status, target).toBe(400);
    }
    expect((await owner.post("/api/disputes").send({ description: "x", against: "not-an-id" })).status).toBe(400);
  });

  it("shows the Against name to the admin and in the resident's history", async () => {
    const adminView = (await admin.get("/api/disputes")).body.disputes.find((d) => d._id === dispute._id);
    expect(adminView.against).toMatchObject({ name: "Arjun Nair", flatNumber: "A-102" });
    expect(adminView.raisedBy.name).toBe("Ravi Kumar");
    const mine = (await owner.get("/api/disputes/my")).body.disputes.find((d) => d._id === dispute._id);
    expect(mine.against.name).toBe("Arjun Nair");
    const theirs = (await tenant2.get("/api/disputes/my")).body;
    expect(theirs.againstMe.map((d) => d._id)).toContain(dispute._id);
  });

  it("lets only the admin change status, and only parties comment", async () => {
    expect((await owner.patch(`/api/disputes/${dispute._id}/status`).send({ status: "Resolved" })).status).toBe(403);
    expect((await tenant2.patch(`/api/disputes/${dispute._id}/status`).send({ status: "Rejected" })).status).toBe(403);
    expect((await admin.patch(`/api/disputes/${dispute._id}/status`).send({ status: "Nope" })).status).toBe(400);
    expect((await admin.patch(`/api/disputes/${dispute._id}/status`).send({ status: "In Review" })).status).toBe(200);
    expect((await owner2.post(`/api/disputes/${dispute._id}/comments`).send({ text: "hi" })).status).toBe(404);
    const res = await tenant2.post(`/api/disputes/${dispute._id}/comments`).send({ text: "That was a one-off" });
    expect(res.body.dispute.comments.at(-1).author.name).toBe("Arjun Nair");
  });

  it("keeps the name, and reports it, if an account record vanishes", async () => {
    const User = require("../models/User");
    const findIssues = require("../scripts/check-integrity");
    expect((await findIssues()).length).toBe(0);
    await User.collection.deleteOne({ email: "tenant2@example.com" }); // simulates the old hard delete
    const view = (await admin.get("/api/disputes")).body.disputes.find((d) => d._id === dispute._id);
    expect(view.against).toMatchObject({ name: "Arjun Nair", removed: true });
    expect((await findIssues()).some((i) => i.includes(`Dispute ${dispute._id}`))).toBe(true);
  });
});
