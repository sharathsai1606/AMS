const PDFDocument = require("pdfkit");
const Income = require("../models/Income");
const MaintenanceSchedule = require("../models/MaintenanceSchedule");
const MaintenanceRecord = require("../models/MaintenanceRecord");
const Setting = require("../models/Setting");
const ledger = require("../services/ledger");
const audit = require("../services/audit");
const access = require("../services/access");
const maintenance = require("../services/maintenance");
const { round, sum } = require("../utils/amounts");
const { sendCsv } = require("../utils/csv");
const { dayOf, periodOf, periodLabel, parsePeriod } = require("../utils/dates");
const { badRequest, conflict, notFound } = require("../utils/http");

/** What every flat was asked to pay for a month, and what came in. */
const flatsFor = async (user, period) => {
  const schedules = await MaintenanceSchedule.find({
    $or: [{ period }, { chargePeriod: period }, { period: null, chargePeriod: null, month: periodLabel(period) }],
  }).distinct("_id");
  const records = await MaintenanceRecord.find({ scheduleId: { $in: schedules } })
    .populate("scheduleId")
    .sort({ flatNumber: 1 });
  return records.map((r) => ({
    _id: r._id,
    flat: r.flatNumber,
    title: r.scheduleId?.month || "",
    amount: maintenance.amountOf(r),
    paid: maintenance.paidOf(r),
    balance: maintenance.balanceOf(r),
    status: maintenance.statusOf(r),
    adjusted: r.adjustments.at(-1)?.reason || "",
    mine: access.same(r.ownerId, user._id),
  }));
};

/** What each flat still owes, counting every charge up to and including a month. */
const duesUpTo = async (period) => {
  const unpaid = await MaintenanceRecord.find({ paid: false }).populate("scheduleId");
  const byFlat = new Map();
  for (const record of unpaid) {
    const schedule = record.scheduleId;
    const chargedFor = maintenance.periodOfSchedule(schedule) || parsePeriod(schedule?.month);
    const balance = maintenance.balanceOf(record);
    if (!balance || !chargedFor || chargedFor > period) continue;
    const row = byFlat.get(record.flatNumber) || { flat: record.flatNumber, amount: 0, charges: [] };
    row.amount = round(row.amount + balance);
    row.charges.push(schedule.month);
    byFlat.set(record.flatNumber, row);
  }
  return [...byFlat.values()].sort((a, b) => a.flat.localeCompare(b.flat));
};

const statementFor = async (req) => {
  const period = req.valid.query.period || periodOf();
  const book = await ledger.build();
  const month = book.months.find((m) => m.period === period) || {
    period, label: periodLabel(period), opening: null, received: 0, spent: 0, closing: null,
  };
  // A payment reference is shown to the committee and to whoever paid it.
  const entries = book.entries
    .filter((e) => e.period === period)
    .map(({ payer, ...e }) => {
      const hidden = e.kind === "maintenance" && req.user.role !== "admin" && !access.same(payer, req.user._id);
      return hidden ? { ...e, reference: "" } : e;
    });
  const [flats, dues] = await Promise.all([flatsFor(req.user, period), duesUpTo(period)]);
  return { book, period, month, entries, flats, dues };
};

const view = async (req, res) => {
  const { book, period, month, entries, flats, dues } = await statementFor(req);
  res.json({
    opening: book.opening,
    balance: book.balance,
    totals: book.totals,
    months: book.months,
    beforeOpening: book.beforeOpening,
    period,
    month,
    entries,
    flats,
    dues,
    due: sum(dues, (d) => d.amount),
  });
};

const rupees = (n) => {
  if (n === null) return "-";
  const digits = Number.isInteger(Number(n)) ? 0 : 2;
  return `Rs ${Number(n).toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
};

const statement = async (req, res) => {
  const { period, month, entries, flats, dues } = await statementFor(req);
  const name = `statement-${period}`;

  if (req.valid.query.format === "csv") {
    return sendCsv(res, `${name}.csv`, [
      ["Date", (e) => e.day],
      ["Details", (e) => e.title],
      ["Flat", (e) => e.flat],
      ["Paid to or from", (e) => e.party],
      ["Method", (e) => e.method],
      ["Reference", (e) => e.reference],
      ["Received (INR)", (e) => (e.cancelled ? "" : e.in || "")],
      ["Spent (INR)", (e) => (e.cancelled ? "" : e.out || "")],
      ["Balance (INR)", (e) => e.balance],
      ["Cancelled", (e) => e.cancelled],
    ], entries);
  }

  const settings = await Setting.current();
  res.set("Content-Type", "application/pdf");
  res.set("Content-Disposition", `attachment; filename="${name}.pdf"`);
  const pdf = new PDFDocument({ size: "A4", margin: 40 });
  pdf.pipe(res);
  // The built-in PDF font has no rupee sign, and would leave a gap for it.
  const write = pdf.text.bind(pdf);
  pdf.text = (value, ...rest) => write(String(value).replace(/₹\s*/g, "Rs "), ...rest);
  pdf.fontSize(18).fillColor("#0F172A").text(settings.apartmentName);
  pdf.fontSize(12).fillColor("#475569").text(`Statement for ${month.label}`).moveDown();
  pdf.fillColor("#0F172A").fontSize(11);
  for (const [label, value] of [
    ["Opening balance", month.opening], ["Received", month.received], ["Spent", month.spent], ["Closing balance", month.closing],
  ]) pdf.text(`${label}:  ${rupees(value)}`);

  const heading = (text) => pdf.moveDown().fontSize(13).text(text).moveDown(0.3).fontSize(10);
  heading("Money in and out");
  if (!entries.length) pdf.text("No entries this month.");
  for (const e of entries) {
    const what = [e.day, e.title, e.flat && `flat ${e.flat}`, e.party].filter(Boolean).join(" | ");
    const money = e.cancelled ? `cancelled: ${e.cancelled}` : e.in ? `+ ${rupees(e.in)}` : `- ${rupees(e.out)}`;
    pdf.text(`${what}  ...  ${money}`).moveDown(0.2);
  }
  heading("Flat by flat");
  if (!flats.length) pdf.text("No charges raised for this month.");
  for (const f of flats) {
    pdf.text(`${f.flat} | ${f.title} | charged ${rupees(f.amount)} | paid ${rupees(f.paid)} | ${f.status}`).moveDown(0.2);
  }
  heading("Total yet to be paid, including earlier months");
  if (!dues.length) pdf.text("Nothing is pending.");
  for (const d of dues) pdf.text(`${d.flat} | ${rupees(d.amount)} | ${d.charges.join(", ")}`).moveDown(0.2);
  pdf.end();
  return undefined;
};

const setOpening = async (req, res) => {
  const { amount, date, reason = "" } = req.body;
  if (dayOf(date) > dayOf()) throw badRequest("The opening date cannot be in the future");
  await Setting.current();
  const settings = await Setting.findOne({ key: "app" }).select("+opening +openingHistory");
  if (settings.opening?.date && !reason) throw badRequest("Say why the opening balance is being changed");
  const entry = { amount, date, reason, by: req.user._id, at: new Date() };
  settings.opening = entry;
  settings.openingHistory.push(entry);
  await settings.save();
  await audit(req, "accounts.opening", { entity: settings, summary: `Opening balance ₹${amount} on ${dayOf(date)}` });
  res.json({ message: "Opening balance saved" });
};

const addIncome = async (req, res) => {
  const income = await Income.create({ ...req.body, createdBy: req.user._id });
  await audit(req, "income.created", { entity: income, summary: `${income.title}: ₹${income.amount}` });
  res.status(201).json({ message: "Income recorded", note: await ledger.openingNote(income.incomeDate), income });
};

const voidIncome = async (req, res) => {
  const income = await Income.findById(req.params.id);
  if (!income) throw notFound("Income");
  if (income.voidedAt) throw conflict("This entry has already been removed");
  income.voidedAt = new Date();
  income.voidReason = req.body.reason;
  await income.save();
  await audit(req, "income.voided", { entity: income, summary: `${income.title}: ${income.voidReason}` });
  res.json({ message: "Entry removed from the balance" });
};

module.exports = { view, statement, setOpening, addIncome, voidIncome };
