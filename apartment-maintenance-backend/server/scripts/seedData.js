// Fictional demo data. Used by scripts/seed.js and the end-to-end tests.
const bcrypt = require("bcryptjs");
const env = require("../config/env");
const User = require("../models/User");
const Property = require("../models/Property");
const Tenancy = require("../models/Tenancy");
const Complaint = require("../models/Complaint");
const Dispute = require("../models/Dispute");
const MaintenanceSchedule = require("../models/MaintenanceSchedule");
const MaintenanceRecord = require("../models/MaintenanceRecord");
const MaintenanceRequest = require("../models/MaintenanceRequest");
const Payment = require("../models/Payment");
const Expense = require("../models/Expense");
const Notification = require("../models/Notification");
const AuditLog = require("../models/AuditLog");
const Counter = require("../models/Counter");
const Setting = require("../models/Setting");
const { recentPeriods, periodLabel, dueDateFor } = require("../utils/dates");
const { syncUserFlats, flatLabel } = require("../services/access");

const DAY = 86400000;
const ago = (days) => new Date(Date.now() - days * DAY);

const seed = async (password) => {
  const hash = await bcrypt.hash(password, 10);
  const person = (name, email, role, extra = {}) =>
    User.create({ name, email: `${email}@example.com`, phone: "+91 90000 00000", role, password: hash, isVerified: true, ...extra });

  const admin = await person("Asha Menon", "admin", "admin");
  const owners = [
    await person("Ravi Kumar", "owner", "owner"),
    await person("Meera Iyer", "owner2", "owner"),
    await person("Daniel Joseph", "owner3", "owner"),
  ];
  const tenants = [
    await person("Priya Sharma", "tenant", "tenant"),
    await person("Arjun Nair", "tenant2", "tenant"),
    await person("Fatima Sheikh", "tenant3", "tenant"),
    await person("Kiran Rao", "tenant4", "tenant"),
  ];
  // Without staff accounts, the committee handles the demo repairs itself.
  const staff = env.features.staff
    ? [
        await person("Suresh Babu", "staff", "staff", { specialization: "Plumbing and water" }),
        await person("Imran Ali", "staff2", "staff", { specialization: "Electrical and lift" }),
      ]
    : [admin, admin];

  const flats = [];
  const layout = [["A", "101", 1, 0], ["A", "102", 1, 0], ["A", "201", 2, 1], ["A", "202", 2, 1], ["B", "101", 1, 2], ["B", "102", 1, 2], ["B", "201", 2, null]];
  for (const [block, flatNumber, floor, o] of layout) {
    flats.push(await Property.create({
      block, flatNumber, floor,
      owner: o === null ? null : owners[o]._id,
      monthlyMaintenance: 2500,
      monthlyRent: 18000 + floor * 1000,
      details: "2 BHK with one covered parking slot",
    }));
  }

  const periods = recentPeriods(6);
  const tenancyFlats = [flats[0], flats[1], flats[2], flats[4]];
  const tenancies = [];
  for (const [i, flat] of tenancyFlats.entries()) {
    tenancies.push(await Tenancy.create({
      property: flat._id,
      tenant: tenants[i]._id,
      owner: flat.owner,
      rent: flat.monthlyRent,
      dueDay: 5,
      startDate: new Date(`${periods[0]}-01T00:00:00Z`),
    }));
  }
  await Property.updateOne({ _id: flats[3]._id }, { ownerOccupied: true });
  await syncUserFlats(...owners.map((o) => o._id), ...tenants.map((t) => t._id));

  let receipt = 0;
  for (const [i, tenancy] of tenancies.entries()) {
    // Each tenant is a different number of months behind, to show every state.
    const paidUpTo = env.features.rent ? periods.slice(0, periods.length - (i % 3)) : [];
    for (const period of paidUpTo) {
      receipt += 1;
      const due = dueDateFor(period, 3);
      await Payment.create({
        type: "rent", payer: tenancy.tenant, owner: tenancy.owner, property: tenancy.property,
        flatNumber: flatLabel(tenancyFlats[i]), tenancy: tenancy._id, period, amount: tenancy.rent,
        method: "bank transfer", reference: `DEMO-NEFT-${receipt}`, status: "completed",
        paidAt: due > new Date() ? new Date() : due, receiptNo: `RCT-${String(receipt).padStart(6, "0")}`,
      });
    }
  }

  const owned = flats.filter((f) => f.owner);
  for (const [i, period] of periods.entries()) {
    const schedule = await MaintenanceSchedule.create({ period, month: periodLabel(period), amount: 2500, dueDate: dueDateFor(period, 10) });
    for (const [j, flat] of owned.entries()) {
      const paid = i < periods.length - 2 || (i === periods.length - 2 && j % 2 === 0);
      const paidDate = paid ? dueDateFor(period, 2) : undefined;
      const record = await MaintenanceRecord.create({
        scheduleId: schedule._id, flatNumber: flatLabel(flat), property: flat._id, ownerId: flat.owner,
        amount: 2500, paid, paidAmount: paid ? 2500 : 0, paidDate, paymentReference: paid ? `DEMO-UPI-${i}${j}` : "",
      });
      if (paid) {
        receipt += 1;
        await Payment.create({
          type: "maintenance", payer: flat.owner, property: flat._id, flatNumber: flatLabel(flat),
          maintenanceRecord: record._id, period, title: periodLabel(period), amount: 2500, method: "upi", status: "completed",
          reference: record.paymentReference, paidAt: paidDate, receiptNo: `RCT-${String(receipt).padStart(6, "0")}`,
        });
      }
    }
  }
  await Counter.create({ _id: "RCT", value: receipt });

  const complaint = (n, tenantIndex, title, status, extra = {}) =>
    Complaint.create({
      complaintNo: `CMP-${String(n).padStart(6, "0")}`,
      title,
      description: `${title}. Reported with details for the management team.`,
      status,
      raisedBy: tenants[tenantIndex]._id,
      property: tenancyFlats[tenantIndex]._id,
      flatNumber: flatLabel(tenancyFlats[tenantIndex]),
      issueDate: ago(12 - n),
      history: [{ at: ago(12 - n), by: tenants[tenantIndex]._id, action: "Complaint submitted" }],
      ...extra,
    });
  await complaint(1, 0, "Loud music late at night", "Pending", { category: "Noise", priority: "Medium" });
  await complaint(2, 0, "Water seepage on bedroom wall", "Assigned", { category: "Plumbing", priority: "High", assignee: staff[0]._id });
  await complaint(3, 1, "Visitor parking blocked", "Escalated to Admin", {
    category: "Parking", forwardedToAdmin: true,
    comments: [{ text: "Needs a society-level rule. Forwarding.", author: owners[0]._id, role: "owner" }],
  });
  await complaint(4, 2, "Corridor lights not working", "Resolved", { category: "Electrical", resolvedAt: ago(2) });
  await Counter.create({ _id: "CMP", value: 4 });

  await Dispute.create({
    raisedBy: owners[0]._id, against: tenants[1]._id, flatNumber: "A-101",
    description: "Balcony wall was altered without permission.", status: "Open",
    raisedBySnapshot: { name: owners[0].name, flatNumber: "A-101" },
    againstSnapshot: { name: tenants[1].name, flatNumber: "A-102" },
  });
  await Dispute.create({
    raisedBy: tenants[0]._id, against: owners[1]._id, flatNumber: "A-101",
    description: "Shared water tank cleaning charges are disputed.", status: "In Review",
    raisedBySnapshot: { name: tenants[0].name, flatNumber: "A-101" },
    againstSnapshot: { name: owners[1].name, flatNumber: "A-201" },
    comments: [{ text: "We are checking the vendor invoice.", author: admin._id, role: "admin" }],
  });

  const slaHours = { Urgent: 24, High: 48, Medium: 96, Low: 168 };
  const request = (n, tenantIndex, category, title, status, priority, daysAgo, extra = {}) => {
    const createdAt = ago(daysAgo);
    return MaintenanceRequest.create({
      requestNo: `MR-${String(n).padStart(6, "0")}`,
      raisedBy: tenants[tenantIndex]._id,
      property: tenancyFlats[tenantIndex]._id,
      flatNumber: flatLabel(tenancyFlats[tenantIndex]),
      category, title, status, priority,
      description: `${title}. Please send someone to check.`,
      preferredVisitTime: "Weekdays after 6 pm",
      slaHours: slaHours[priority],
      expectedResolutionAt: new Date(createdAt.getTime() + slaHours[priority] * 3600000),
      createdAt,
      timeline: [{ at: createdAt, by: tenants[tenantIndex]._id, type: "status", text: "Request submitted" }],
      ...extra,
    });
  };
  await request(1, 0, "Plumbing", "Kitchen sink is leaking", "In Progress", "High", 5, { assignee: staff[0]._id, acceptedAt: ago(4) });
  await request(2, 0, "Electrical", "Bathroom exhaust fan stopped", "Submitted", "Medium", 1);
  await request(3, 1, "Lift", "Lift stops between floors", "Assigned", "Urgent", 2, { assignee: staff[1]._id });
  await request(4, 2, "Cleaning", "Stairwell needs cleaning", "Resolved", "Low", 20, {
    assignee: staff[0]._id, resolvedAt: ago(17), resolutionNotes: "Deep cleaned all floors.",
  });
  await request(5, 3, "Security", "Intercom not ringing", "Closed", "Medium", 45, {
    assignee: staff[1]._id, resolvedAt: ago(43), closedAt: ago(42), resolutionNotes: "Replaced the handset.",
  });
  await Counter.create({ _id: "MR", value: 5 });

  for (const [i, period] of periods.entries()) {
    for (const [title, category, amount, vendor] of [
      ["Common area electricity", "Electricity", 14000 + i * 600, "State Power Board"],
      ["Security agency fee", "Security", 32000, "Guardline Services"],
      ["Lift service visit", "Lift maintenance", 4500 + (i % 2) * 1500, "Uplift Engineers"],
    ]) {
      await Expense.create({ title, category, amount, vendor, expenseDate: dueDateFor(period, 1), createdBy: admin._id, reference: `DEMO-${period}` });
    }
  }

  const note = (user, title, message, type) => Notification.create({ recipient: user._id, title, message, type });
  await note(admin, "New maintenance request", "MR-000002 from flat A-101 is waiting for review.", "request_new");
  await note(owners[0], "Maintenance fee generated", `Maintenance for ${periodLabel(periods.at(-1))} is due.`, "maintenance_fee");
  await note(tenants[0], "Welcome to SV Prime", "Your account and flat are set up.", "account");
  await note(staff[0], "New work assigned to you", "MR-000001: Kitchen sink is leaking", "request_assigned");

  await AuditLog.create([
    { actor: admin._id, action: "maintenance.generated", summary: `${periodLabel(periods.at(-1))}: ${owned.length} record(s)` },
    { actor: tenants[0]._id, action: "request.created", summary: "MR-000002: Bathroom exhaust fan stopped" },
  ]);
  const settings = await Setting.current();
  settings.defaultMaintenanceAmount = 2500;
  settings.opening = { amount: 250000, date: new Date(`${periods[0]}-01T00:00:00Z`), by: admin._id, at: new Date() };
  await settings.save();

  return { admin, owners, tenants, staff };
};

module.exports = seed;
