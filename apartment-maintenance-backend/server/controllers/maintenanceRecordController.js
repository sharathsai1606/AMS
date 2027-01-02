const MaintenanceRecord = require("../models/MaintenanceRecord");
const MaintenanceSchedule = require("../models/MaintenanceSchedule");
const Payment = require("../models/Payment");
const maintenance = require("../services/maintenance");
const { openingNote } = require("../services/ledger");
const audit = require("../services/audit");
const { notify } = require("../services/notify");
const { sum } = require("../utils/amounts");
const { sendCsv } = require("../utils/csv");
const { dayOf } = require("../utils/dates");
const { forbidden, searchRegex } = require("../utils/http");

/** Owners are always limited to their own records, whatever the query says. */
const filterFor = async (req) => {
  const { ownerId, scheduleId, status, flat, period } = req.valid.query;
  const filter = {};
  if (req.user.role === "owner") {
    if (ownerId && ownerId !== String(req.user._id)) throw forbidden("You can only view your own maintenance records");
    filter.ownerId = req.user._id;
  } else if (ownerId) filter.ownerId = ownerId;
  if (scheduleId) filter.scheduleId = scheduleId;
  else if (period) {
    filter.scheduleId = { $in: await MaintenanceSchedule.find({ $or: [{ period }, { chargePeriod: period }] }).distinct("_id") };
  }
  if (status) filter.paid = status === "paid";
  if (flat) filter.flatNumber = searchRegex(flat);
  return filter;
};

const load = async (filter) => {
  const records = await MaintenanceRecord.find(filter)
    .populate("scheduleId")
    .populate("ownerId", "name email")
    .sort({ createdAt: -1 })
    .limit(2000);
  const payments = await Payment.find({ maintenanceRecord: { $in: records.map((r) => r._id) } }).sort({ paidAt: 1 });
  const now = new Date();
  return records.map((r) => {
    const status = maintenance.statusOf(r, now);
    return {
      _id: r._id,
      flatNumber: r.flatNumber,
      ownerId: r.ownerId?._id || null,
      ownerName: r.ownerId?.name || "Unknown owner",
      scheduleId: r.scheduleId,
      amount: maintenance.amountOf(r),
      paidAmount: maintenance.paidOf(r),
      balance: maintenance.balanceOf(r),
      status,
      paid: r.paid,
      paidDate: r.paidDate || null,
      paymentReference: r.paymentReference,
      paymentMethod: r.paymentMethod,
      overdue: status === "Overdue",
      adjustments: r.adjustments.map(({ from, to, reason, at }) => ({ from, to, reason, at })),
      payments: payments
        .filter((p) => String(p.maintenanceRecord) === String(r._id))
        .map(({ _id, amount, paidAt, method, reference, status: state, receiptNo, reversalReason }) => (
          { _id, amount, paidAt, method, reference, status: state, receiptNo, reversalReason }
        )),
    };
  });
};

const summarise = (rows) => ({
  total: sum(rows, (r) => r.amount),
  paid: sum(rows, (r) => r.paidAmount),
  outstanding: sum(rows, (r) => r.balance),
  paidCount: rows.filter((r) => r.balance === 0).length,
  unpaidCount: rows.filter((r) => r.balance > 0).length,
});

const list = async (req, res) => res.json(await load(await filterFor(req)));

const summary = async (req, res) => res.json(summarise(await load(await filterFor(req))));

const exportCsv = async (req, res) => {
  const day = (d) => (d ? dayOf(d) : "");
  sendCsv(res, "maintenance-report.csv", [
    ["Month", (r) => r.scheduleId?.month],
    ["Flat", (r) => r.flatNumber],
    ["Owner", (r) => r.ownerName],
    ["Amount (INR)", (r) => r.amount],
    ["Paid (INR)", (r) => r.paidAmount],
    ["Balance (INR)", (r) => r.balance],
    ["Due date", (r) => day(r.scheduleId?.dueDate)],
    ["Status", (r) => r.status],
    ["Paid on", (r) => day(r.paidDate)],
    ["Reference", (r) => r.paymentReference],
  ], await load(await filterFor(req)));
};

const about = (record) => `${record.scheduleId?.month || "Maintenance"} for flat ${record.flatNumber}`;
const link = (record) => ({ relatedEntityId: record._id, relatedEntityType: "MaintenanceRecord" });

const markPaid = async (req, res) => {
  const { record, payment } = await maintenance.recordPayment(req.params.id, req.body);
  const full = record.paid;
  await notify(record.ownerId, { type: "payment", title: "Maintenance payment recorded", message: full ? `${about(record)} is marked as paid.` : `₹${payment.amount} received towards ${about(record)}.`, ...link(record) });
  await audit(req, "maintenance.paid", { entity: record, summary: `Flat ${record.flatNumber} ${record.scheduleId?.month || ""}: ₹${payment.amount}` });
  res.json({ message: full ? "Marked as paid" : "Part payment recorded", note: await openingNote(payment.paidAt), record });
};

const setAmount = async (req, res) => {
  const before = await maintenance.load(req.params.id);
  const record = await maintenance.adjust(before, { ...req.body, userId: req.user._id });
  await notify(record.ownerId, { type: "maintenance_fee", title: "Maintenance charge changed", message: `${about(record)} is now ₹${record.amount}: ${req.body.reason}`, ...link(record) });
  await audit(req, "maintenance.adjusted", { entity: record, summary: `${about(record)}: ₹${record.amount} (${req.body.reason})` });
  res.json({ message: "Charge updated", record });
};

const reverse = async (req, res) => {
  const { payment, record } = await maintenance.reversePayment(req.params.id, { reason: req.body.reason, userId: req.user._id });
  await notify(payment.payer, { type: "payment", title: "Payment entry reversed", message: `₹${payment.amount} for flat ${payment.flatNumber} was reversed: ${req.body.reason}`, ...(record && link(record)) });
  await audit(req, "maintenance.reversed", { entity: payment, summary: `Flat ${payment.flatNumber}: ₹${payment.amount} (${req.body.reason})` });
  res.json({ message: "Payment reversed" });
};

module.exports = { list, summary, exportCsv, markPaid, setAmount, reverse };
