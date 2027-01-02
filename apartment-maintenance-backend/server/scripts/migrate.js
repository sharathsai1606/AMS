// Brings data from the first version of the app up to date.
// Dry run by default; add --apply to write. Only adds or fills fields; deletes nothing.
const mongoose = require("mongoose");
const env = require("../config/env");
const connectDB = require("../config/db");
const User = require("../models/User");
const Property = require("../models/Property");
const Tenancy = require("../models/Tenancy");
const TenantPayment = require("../models/TenantPayment");
const Complaint = require("../models/Complaint");
const MaintenanceSchedule = require("../models/MaintenanceSchedule");
const MaintenanceRecord = require("../models/MaintenanceRecord");
const Counter = require("../models/Counter");
const { hashToken } = require("../services/tokens");
const { syncUserFlats, residencesOf, flatLabel } = require("../services/access");
const { parsePeriod } = require("../utils/dates");

const migrate = async ({ apply, log = console.log }) => {
  const report = { propertiesCreated: 0, tenanciesCreated: 0, complaintsLinked: 0, schedulesUpdated: 0, recordsUpdated: 0, needsReview: [] };
  const review = (message) => report.needsReview.push(message);
  const write = (fn) => (apply ? fn() : null);

  const legacy = await User.find({ verificationToken: { $ne: null }, verificationTokenExpires: null }).select("+verificationToken");
  for (const user of legacy) {
    await write(() => User.updateOne({ _id: user._id }, { verificationToken: hashToken(user.verificationToken), verificationTokenExpires: new Date(Date.now() + 86400000) }));
  }
  await write(() => User.updateMany({ isActive: { $exists: false } }, { isActive: true }));

  // Flats, from what verified owners typed at sign-up. Conflicting claims are left alone.
  const claims = new Map();
  for (const owner of await User.find({ role: "owner", isVerified: true })) {
    for (const flat of String(owner.flatNumber || "").split(",").map((f) => f.trim().toUpperCase()).filter(Boolean)) {
      claims.set(flat, [...(claims.get(flat) || []), owner]);
    }
  }
  const existing = await Property.find();
  const known = new Map(existing.map((p) => [flatLabel(p), p]));
  for (const [flat, owners] of claims) {
    if (known.has(flat)) continue;
    if (owners.length > 1) {
      review(`Flat ${flat} is claimed by several owners: ${owners.map((o) => o.email).join(", ")}`);
      continue;
    }
    report.propertiesCreated += 1;
    const doc = new Property({ flatNumber: flat, owner: owners[0]._id });
    await write(() => doc.save());
    known.set(flat, doc);
  }

  // Tenancies, from the old rent table.
  for (const row of await TenantPayment.find()) {
    const property = known.get(row.flat.trim().toUpperCase());
    const matches = await User.find({ role: "tenant", name: row.name });
    if (!property || matches.length !== 1 || String(property.owner) !== String(row.ownerId)) {
      review(`Rent row for flat ${row.flat} (${row.name}) could not be matched to a flat, owner and tenant`);
      continue;
    }
    if (await Tenancy.exists({ status: "active", $or: [{ property: property._id }, { tenant: matches[0]._id }] })) continue;
    report.tenanciesCreated += 1;
    // History starts now: no past months are invented as unpaid.
    await write(() => Tenancy.create({ property: property._id, tenant: matches[0]._id, owner: property.owner, rent: row.rent, dueDay: row.dueDate.getUTCDate() }));
  }
  for (const user of await User.find({ role: "tenant", flatNumber: { $ne: "" } })) {
    if (!(await Tenancy.exists({ tenant: user._id }))) review(`Tenant ${user.email} (flat ${user.flatNumber}) has no tenancy yet`);
  }

  for (const complaint of await Complaint.find({ property: null })) {
    const property = known.get(String(complaint.flatNumber).trim().toUpperCase());
    if (!property) continue;
    report.complaintsLinked += 1;
    await write(async () => Complaint.updateOne({ _id: complaint._id }, { property: property._id, complaintNo: complaint.complaintNo || (await Counter.next("CMP")) }));
  }

  const periods = new Set(await MaintenanceSchedule.find({ period: { $type: "string" } }).distinct("period"));
  for (const schedule of await MaintenanceSchedule.find({ period: null })) {
    const period = parsePeriod(schedule.month);
    if (!period || periods.has(period)) {
      review(`Maintenance schedule "${schedule.month}" (${schedule._id}) is unreadable or duplicated`);
      continue;
    }
    periods.add(period);
    report.schedulesUpdated += 1;
    await write(() => MaintenanceSchedule.updateOne({ _id: schedule._id }, { period }));
  }

  for (const record of await MaintenanceRecord.find({ amount: null }).populate("scheduleId")) {
    if (!record.scheduleId) {
      review(`Maintenance record ${record._id} has no schedule`);
      continue;
    }
    report.recordsUpdated += 1;
    const property = known.get(String(record.flatNumber).trim().toUpperCase());
    await write(() => MaintenanceRecord.updateOne({ _id: record._id }, { amount: record.scheduleId.amount, property: property?._id || null }));
  }

  // Only people who have a flat are relabelled; others keep what they typed.
  if (apply) {
    for (const user of await User.find({ role: { $in: ["owner", "tenant"] } })) {
      if ((await residencesOf(user)).length) await syncUserFlats(user._id);
    }
  }

  // The old sign-up form let anyone pick the admin role.
  for (const admin of await User.find({ role: "admin" })) review(`Confirm this administrator is genuine: ${admin.email}`);

  log(apply ? "Applied:" : "Dry run (nothing written). Would apply:");
  log(JSON.stringify(report, null, 2));
  return report;
};

module.exports = migrate;

if (require.main === module) {
  (async () => {
    env.assertRequired();
    await connectDB(env.mongoUri);
    await migrate({ apply: process.argv.includes("--apply") });
  })()
    .catch((err) => {
      console.error(err.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}
