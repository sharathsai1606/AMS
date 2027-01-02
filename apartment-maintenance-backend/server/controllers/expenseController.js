const env = require("../config/env");
const Expense = require("../models/Expense");
const audit = require("../services/audit");
const { openingNote } = require("../services/ledger");
const { storeUpload } = require("../services/files");
const { sendCsv } = require("../utils/csv");
const { conflict, notFound, searchRegex, paginate } = require("../utils/http");

const populate = [
  { path: "receipt", select: "originalName mimeType size" },
  { path: "createdBy", select: "name" },
];

const filterFrom = (query) => {
  const { category, from, to, search } = query;
  const filter = { voidedAt: null };
  if (category) filter.category = category;
  if (from || to) filter.expenseDate = { ...(from && { $gte: from }), ...(to && { $lte: new Date(to.getTime() + 86399999) }) };
  if (search) filter.$or = ["title", "vendor", "reference", "description"].map((f) => ({ [f]: searchRegex(search) }));
  return filter;
};

const group = async (filter, key) =>
  Expense.aggregate([
    { $match: Expense.find(filter).cast() },
    { $group: { _id: key, amount: { $sum: "$amount" } } },
    { $sort: { _id: 1 } },
  ]);

const list = async (req, res) => {
  const filter = filterFrom(req.valid.query);
  const [result, byCategory, byMonth] = await Promise.all([
    paginate(Expense, filter, req.valid.query, { sort: { expenseDate: -1 }, populate }),
    group(filter, "$category"),
    group(filter, { $dateToString: { format: "%Y-%m", date: "$expenseDate", timezone: env.timezone } }),
  ]);
  res.json({
    ...result,
    totalAmount: byCategory.reduce((s, c) => s + c.amount, 0),
    byCategory: byCategory.map((c) => ({ category: c._id, amount: c.amount })),
    byMonth: byMonth.map((m) => ({ period: m._id, amount: m.amount })),
  });
};

const attachReceipt = async (req, expense) => {
  if (!req.file) return;
  const doc = await storeUpload(req.file, { uploadedBy: req.user._id, category: "expense_receipt", relatedType: "Expense", relatedId: expense._id });
  expense.receipt = doc._id;
};

const create = async (req, res) => {
  const expense = new Expense({ ...req.body, createdBy: req.user._id });
  await attachReceipt(req, expense);
  await expense.save();
  await audit(req, "expense.created", { entity: expense, summary: `${expense.title}: ₹${expense.amount}` });
  res.status(201).json({ message: "Expense recorded", note: await openingNote(expense.expenseDate), expense });
};

const findLive = async (id) => {
  const expense = await Expense.findById(id);
  if (!expense) throw notFound("Expense");
  if (expense.voidedAt) throw conflict("This expense has been voided");
  return expense;
};

const update = async (req, res) => {
  const expense = await findLive(req.params.id);
  const before = expense.amount;
  expense.set(req.body);
  if (expense.amount !== before) expense.history.push({ amount: before, at: new Date(), by: req.user._id });
  await attachReceipt(req, expense);
  await expense.save();
  await audit(req, "expense.updated", { entity: expense, summary: `${expense.title}: ₹${expense.amount}` });
  res.json({ message: "Expense updated", note: await openingNote(expense.expenseDate), expense });
};

const voidExpense = async (req, res) => {
  const expense = await findLive(req.params.id);
  expense.voidedAt = new Date();
  expense.voidReason = req.body.reason || "Removed by administrator";
  await expense.save();
  await audit(req, "expense.voided", { entity: expense, summary: `${expense.title}: ${expense.voidReason}` });
  res.json({ message: "Expense voided" });
};

const exportCsv = async (req, res) => {
  const rows = await Expense.find(filterFrom(req.valid.query)).sort({ expenseDate: -1 }).limit(5000);
  sendCsv(res, "expenses-report.csv", [
    ["Date", (e) => e.expenseDate.toISOString().slice(0, 10)],
    ["Title", (e) => e.title],
    ["Category", (e) => e.category],
    ["Amount (INR)", (e) => e.amount],
    ["Vendor", (e) => e.vendor],
    ["Method", (e) => e.paymentMethod],
    ["Reference", (e) => e.reference],
    ["Description", (e) => e.description],
  ], rows);
};

module.exports = { list, create, update, voidExpense, exportCsv };
