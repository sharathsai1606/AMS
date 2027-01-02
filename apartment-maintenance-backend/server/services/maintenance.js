// A flat's monthly charge: what is owed, what has been paid, and corrections.
const MaintenanceRecord = require("../models/MaintenanceRecord");
const Payment = require("../models/Payment");
const Counter = require("../models/Counter");
const { round } = require("../utils/amounts");
const { dayOf, periodOf } = require("../utils/dates");
const { badRequest, conflict, notFound } = require("../utils/http");

const amountOf = (r) => r.amount ?? r.scheduleId?.amount ?? 0;
const paidOf = (r) => r.paidAmount ?? (r.paid ? amountOf(r) : 0);
const balanceOf = (r) => round(Math.max(amountOf(r) - paidOf(r), 0));
const periodOfSchedule = (s) => s?.period || s?.chargePeriod || "";

const statusOf = (r, now = new Date()) => {
  if (amountOf(r) === 0) return "Waived";
  if (balanceOf(r) === 0) return "Paid";
  if (r.scheduleId?.dueDate && dayOf(now) > dayOf(r.scheduleId.dueDate)) return "Overdue";
  return paidOf(r) > 0 ? "Part paid" : "Unpaid";
};

const load = async (id) => {
  const record = await MaintenanceRecord.findById(id).populate("scheduleId");
  if (!record) throw notFound("Record");
  return record;
};

/**
 * Writes only if nobody else changed the money on this record in the meantime,
 * so two clicks cannot count the same payment twice.
 */
const change = async (record, set, push) => {
  const updated = await MaintenanceRecord.findOneAndUpdate(
    { _id: record._id, paidAmount: record.paidAmount ?? null, amount: record.amount ?? null },
    { $set: set, ...(push && { $push: push }) },
    { returnDocument: "after" }
  ).populate("scheduleId");
  if (!updated) throw conflict("This record was just changed by someone else. Refresh and try again.");
  return updated;
};

const recordPayment = async (id, { amount, reference = "", paymentDate, method = "offline" }) => {
  const record = await load(id);
  const due = balanceOf(record);
  if (due === 0) throw conflict("This record is already marked as paid");
  const paying = round(amount ?? due);
  if (paying <= 0 || paying > due) throw badRequest(`Enter an amount between 1 and ${due}`);

  const paidAt = paymentDate || new Date();
  const paidAmount = round(paidOf(record) + paying);
  const updated = await change(record, {
    amount: amountOf(record),
    paidAmount,
    paid: paidAmount >= amountOf(record),
    paidDate: paidAt,
    paymentReference: reference,
    paymentMethod: method,
  });

  try {
    const payment = await Payment.create({
      type: "maintenance",
      payer: record.ownerId,
      property: record.property,
      flatNumber: record.flatNumber,
      maintenanceRecord: record._id,
      period: periodOfSchedule(record.scheduleId) || periodOf(paidAt),
      title: record.scheduleId?.month || "",
      amount: paying,
      method,
      reference,
      status: "completed",
      paidAt,
      receiptNo: await Counter.next("RCT"),
    });
    return { record: updated, payment };
  } catch (err) {
    // No ledger entry means no money received: put the record back.
    await change(updated, { paidAmount: paidOf(record), paid: record.paid, paidDate: record.paidDate ?? null });
    throw err;
  }
};

/** Takes back a payment entered by mistake. The entry stays, marked as reversed. */
const reversePayment = async (paymentId, { reason, userId }) => {
  const payment = await Payment.findOneAndUpdate(
    { _id: paymentId, type: "maintenance", status: "completed" },
    { status: "reversed", reversedAt: new Date(), reversedBy: userId, reversalReason: reason },
    { returnDocument: "after" }
  );
  if (!payment) throw conflict("That payment does not exist or was already reversed");

  const record = await MaintenanceRecord.findById(payment.maintenanceRecord).populate("scheduleId");
  if (!record) return { payment, record: null };
  const latest = await Payment.findOne({ maintenanceRecord: record._id, status: "completed" }).sort({ paidAt: -1 });
  const paidAmount = round(Math.max(paidOf(record) - payment.amount, 0));
  const updated = await change(record, {
    paidAmount,
    paid: paidAmount >= amountOf(record),
    paidDate: latest?.paidAt ?? null,
    paymentReference: latest?.reference ?? "",
    paymentMethod: latest?.method ?? "",
  });
  return { payment, record: updated };
};

/** Changes what one flat is charged: a discount, an extra, or a waiver (0). */
const adjust = async (record, { amount, reason, userId }) => {
  const next = round(amount);
  const before = amountOf(record);
  if (next === before) return record;
  if (next < paidOf(record)) {
    throw badRequest(`Flat ${record.flatNumber} has already paid ${paidOf(record)}. Reverse that payment first.`);
  }
  return change(
    record,
    { amount: next, paidAmount: paidOf(record), paid: paidOf(record) >= next },
    { adjustments: { from: before, to: next, reason, by: userId, at: new Date() } }
  );
};

module.exports = { amountOf, paidOf, balanceOf, statusOf, periodOfSchedule, load, recordPayment, reversePayment, adjust };
