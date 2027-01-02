const MaintenanceSchedule = require("../models/MaintenanceSchedule");
const MaintenanceRecord = require("../models/MaintenanceRecord");
const Property = require("../models/Property");
const Setting = require("../models/Setting");
const maintenance = require("../services/maintenance");
const audit = require("../services/audit");
const { notify } = require("../services/notify");
const { flatLabel } = require("../services/access");
const { parsePeriod, periodLabel, niceDay } = require("../utils/dates");
const { badRequest, conflict, notFound } = require("../utils/http");

/** The month's schedule, or the named one-off collection, if it exists already. */
const findSchedule = ({ period, special, title }) =>
  MaintenanceSchedule.findOne(
    special
      ? { kind: "special", chargePeriod: period, month: title }
      : // Schedules created before periods existed are matched by their label.
        { kind: { $ne: "special" }, $or: [{ period }, { month: periodLabel(period) }] }
  );

/**
 * Creates a charge and one record per owned flat. Running it again for the same
 * month only adds records for flats that do not have one yet.
 */
const createScheduleAndRecords = async (req, res) => {
  const { month, amount, dueDate, useFlatAmounts, kind, title } = req.body;
  const period = parsePeriod(month);
  if (!period) throw badRequest("Month must look like 2026-08 or August 2026");
  const special = kind === "special";
  if (special && !title) throw badRequest("Say what this one-off collection is for");

  const properties = await Property.find({ isActive: true, owner: { $ne: null } }).populate("owner", "isActive");
  const eligible = properties.filter((p) => p.owner && p.owner.isActive !== false);
  // Said out loud, so no flat drops out of billing unnoticed.
  const everyFlat = await Property.find({ isActive: true });
  const billable = new Set(eligible.map((p) => String(p._id)));
  const notBilled = everyFlat.filter((p) => !billable.has(String(p._id))).map(flatLabel).sort();
  if (!eligible.length) throw badRequest("No active flats have an owner yet");

  const name = special ? title : periodLabel(period);
  let schedule = await findSchedule({ period, special, title });
  const existed = Boolean(schedule);
  if (schedule && schedule.amount !== amount) {
    throw conflict(`${name} already exists with a different amount. Use "Change amount" instead.`);
  }
  schedule ||= await MaintenanceSchedule.create({
    month: name,
    ...(special ? { kind: "special", chargePeriod: period } : { period, useFlatAmounts }),
    amount,
    dueDate,
  });

  const existing = await MaintenanceRecord.find({ scheduleId: schedule._id }).select("ownerId flatNumber property");
  const covered = new Set(
    existing.flatMap((r) => [String(r.property), `${r.ownerId}|${r.flatNumber}`])
  );
  const records = eligible
    .filter((p) => !covered.has(String(p._id)) && !covered.has(`${p.owner._id}|${flatLabel(p)}`))
    .map((p) => ({
      scheduleId: schedule._id,
      flatNumber: flatLabel(p),
      property: p._id,
      ownerId: p.owner._id,
      amount: schedule.useFlatAmounts && p.monthlyMaintenance > 0 ? p.monthlyMaintenance : schedule.amount,
    }));
  if (records.length) await MaintenanceRecord.insertMany(records);

  for (const ownerId of new Set(records.map((r) => String(r.ownerId)))) {
    await notify(ownerId, {
      type: "maintenance_fee",
      title: "Maintenance fee generated",
      message: `${special ? name : `Maintenance for ${name}`} is due on ${niceDay(schedule.dueDate)}.`,
      relatedEntityId: schedule._id,
      relatedEntityType: "MaintenanceRecord",
    });
  }
  await audit(req, "maintenance.generated", { entity: schedule, summary: `${name}: ${records.length} record(s)` });

  const done = records.length
    ? `${records.length} maintenance record(s) created for ${name}`
    : `Records for ${name} already exist`;
  res.status(existed ? 200 : 201).json({
    message: notBilled.length ? `${done}. Not billed, no active owner: ${notBilled.join(", ")}.` : done,
    notBilled,
    schedule,
    created: records.length,
  });
};

/**
 * Changes a charge for every flat that is on the common amount. Flats with
 * their own amount, or that have already paid more, are left as they are.
 */
const changeAmount = async (req, res) => {
  const { amount, reason } = req.body;
  const schedule = await MaintenanceSchedule.findById(req.params.id);
  if (!schedule) throw notFound("Charge");
  const records = await MaintenanceRecord.find({ scheduleId: schedule._id }).populate("scheduleId");

  let changed = 0;
  const skipped = [];
  for (const record of records) {
    if (maintenance.amountOf(record) !== schedule.amount || maintenance.paidOf(record) > amount) {
      skipped.push(record.flatNumber);
      continue;
    }
    await maintenance.adjust(record, { amount, reason, userId: req.user._id });
    await notify(record.ownerId, { type: "maintenance_fee", title: "Maintenance charge changed", message: `${schedule.month} is now ₹${amount}: ${reason}`, relatedEntityId: record._id, relatedEntityType: "MaintenanceRecord" });
    changed += 1;
  }
  schedule.amount = amount;
  await schedule.save();
  await audit(req, "maintenance.amount", { entity: schedule, summary: `${schedule.month}: ₹${amount} (${reason})` });
  res.json({
    message: `${changed} flat(s) now charged ₹${amount}.${skipped.length ? ` Left unchanged: ${skipped.join(", ")}.` : ""}`,
    changed,
    skipped,
  });
};

/** The common monthly amount offered for future months. */
const setDefaultAmount = async (req, res) => {
  const settings = await Setting.current();
  settings.defaultMaintenanceAmount = req.body.amount;
  await settings.save();
  await audit(req, "maintenance.default_amount", { entity: settings, summary: `Monthly amount set to ₹${req.body.amount}` });
  res.json({ message: "Monthly amount saved. It applies to charges you create from now on." });
};

const listSchedules = async (req, res) => res.json({ items: await MaintenanceSchedule.find().sort({ dueDate: -1 }).limit(60) });

module.exports = { createScheduleAndRecords, changeAmount, setDefaultAmount, listSchedules };
