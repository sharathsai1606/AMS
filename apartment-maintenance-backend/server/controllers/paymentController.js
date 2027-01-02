const PDFDocument = require("pdfkit");
const Payment = require("../models/Payment");
const Tenancy = require("../models/Tenancy");
const Setting = require("../models/Setting");
const { flatLabel } = require("../services/access");
const { rentSchedule } = require("../services/rent");
const { sendCsv } = require("../utils/csv");
const { periodLabel, recentPeriods, addMonths, periodOf } = require("../utils/dates");
const { notFound, searchRegex, paginate } = require("../utils/http");

const populate = [
  { path: "payer", select: "name email" },
  { path: "owner", select: "name" },
];

const scope = (user) => {
  if (user.role === "admin") return {};
  // Owners see rent paid to them and their own maintenance payments.
  if (user.role === "owner") return { $or: [{ owner: user._id }, { payer: user._id }] };
  return { payer: user._id };
};

const filterFrom = (req) => {
  const { status, type, period, flat, search } = req.valid.query;
  const clauses = [scope(req.user)];
  if (status) clauses.push({ status });
  if (type) clauses.push({ type });
  if (period) clauses.push({ period });
  if (flat) clauses.push({ flatNumber: searchRegex(flat) });
  if (search) clauses.push({ $or: ["receiptNo", "captureId", "orderId", "reference", "flatNumber"].map((f) => ({ [f]: searchRegex(search) })) });
  return { $and: clauses };
};

const list = async (req, res) => {
  const filter = filterFrom(req);
  const result = await paginate(Payment, filter, req.valid.query, { populate });
  const totals = await Payment.aggregate([
    { $match: Payment.find(filter).cast() },
    { $group: { _id: "$status", amount: { $sum: "$amount" }, count: { $sum: 1 } } },
  ]);
  const summary = Object.fromEntries(totals.map((t) => [t._id, { amount: t.amount, count: t.count }]));
  res.json({ ...result, summary });
};

const exportCsv = async (req, res) => {
  const rows = await Payment.find(filterFrom(req)).sort({ createdAt: -1 }).limit(5000).populate(populate);
  sendCsv(res, "payments-report.csv", [
    ["Receipt", (p) => p.receiptNo],
    ["Type", (p) => p.type],
    ["Period", (p) => p.period],
    ["Flat", (p) => p.flatNumber],
    ["Paid by", (p) => p.payer?.name],
    ["Amount (INR)", (p) => p.amount],
    ["Status", (p) => p.status],
    ["Method", (p) => p.method],
    ["Transaction", (p) => p.captureId || p.reference],
    ["Paid on", (p) => (p.paidAt ? p.paidAt.toISOString().slice(0, 10) : "")],
  ], rows);
};

const myRentSchedule = async (req, res) => {
  const tenancy = await Tenancy.findOne({ tenant: req.user._id, status: "active" })
    .populate("property", "block flatNumber floor details")
    .populate("owner", "name email phone");
  if (!tenancy) return res.json({ tenancy: null, months: [] });
  res.json({
    tenancy: { ...tenancy.toObject(), flat: flatLabel(tenancy.property) },
    months: await rentSchedule(tenancy),
  });
};

/** Expected, received and pending rent per month for one owner (last 12 months). */
const ownerRent = async (ownerId) => {
  const periods = recentPeriods(12);
  const totals = Object.fromEntries(periods.map((p) => [p, { period: p, label: periodLabel(p), expected: 0, received: 0, pending: 0 }]));
  const tenancies = await Tenancy.find({ owner: ownerId }).populate("tenant", "name").populate("property", "block flatNumber");
  const tenants = [];
  for (const tenancy of tenancies) {
    const months = await rentSchedule(tenancy);
    for (const m of months) {
      const row = totals[m.period];
      if (!row) continue;
      row.expected += m.amount;
      row[m.status === "paid" ? "received" : "pending"] += m.amount;
    }
    if (tenancy.status === "active") {
      tenants.push({
        tenant: tenancy.tenant?.name,
        flat: tenancy.property ? flatLabel(tenancy.property) : "",
        rent: tenancy.rent,
        pending: months.filter((m) => m.status !== "paid").reduce((s, m) => s + m.amount, 0),
        pendingMonths: months.filter((m) => m.status !== "paid").map((m) => m.label),
      });
    }
  }
  return { months: Object.values(totals), tenants };
};

const ownerSummary = async (req, res) => res.json(await ownerRent(req.user._id));

const receipt = async (req, res) => {
  const payment = await Payment.findOne({ $and: [{ _id: req.params.id, status: "completed" }, scope(req.user)] }).populate(populate);
  if (!payment) throw notFound("Receipt");
  const settings = await Setting.current();

  res.set("Content-Type", "application/pdf");
  res.set("Content-Disposition", `attachment; filename="receipt-${payment.receiptNo}.pdf"`);
  const pdf = new PDFDocument({ size: "A5", margin: 40 });
  pdf.pipe(res);
  pdf.fontSize(18).text(settings.apartmentName);
  pdf.fontSize(12).fillColor("#64748B").text("Payment receipt").moveDown();
  pdf.fillColor("#0F172A");
  const rows = [
    ["Receipt no.", payment.receiptNo],
    ["Date", payment.paidAt.toISOString().slice(0, 10)],
    ["Received from", payment.payer?.name || "-"],
    ["Flat", payment.flatNumber],
    ["For", `${payment.type === "rent" ? "Rent" : "Maintenance"} - ${payment.title || (payment.period ? periodLabel(payment.period) : "-")}`],
    ["Amount", `INR ${payment.amount.toFixed(2)}`],
    ["Method", payment.method],
    ["Transaction", payment.captureId || payment.reference || "-"],
  ];
  for (const [label, value] of rows) pdf.fontSize(11).text(`${label}:  ${value}`).moveDown(0.4);
  pdf.end();
};

module.exports = { list, exportCsv, myRentSchedule, ownerSummary, ownerRent, receipt, addMonths, periodOf };
