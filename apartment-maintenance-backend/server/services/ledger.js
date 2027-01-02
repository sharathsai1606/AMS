// The apartment's accounts, worked out from the records each time they are read.
// Balance = opening amount + money received - money spent.
const Payment = require("../models/Payment");
const Income = require("../models/Income");
const Expense = require("../models/Expense");
const Setting = require("../models/Setting");
const { round, sum } = require("../utils/amounts");
const { dayOf, niceDay, periodOf, periodLabel, addMonths } = require("../utils/dates");

const fromMaintenance = (p) => ({
  _id: p._id,
  kind: "maintenance",
  date: p.paidAt,
  title: `Maintenance${p.title ? ` - ${p.title}` : ""}`,
  flat: p.flatNumber,
  party: "",
  method: p.method,
  reference: p.reference || p.captureId || "",
  payer: p.payer,
  in: p.amount,
  out: 0,
  cancelled: p.status === "reversed" ? p.reversalReason || "Reversed" : "",
});

const fromIncome = (i) => ({
  _id: i._id,
  kind: "income",
  date: i.incomeDate,
  title: i.title,
  flat: "",
  party: i.source,
  method: i.method,
  reference: i.reference,
  in: i.amount,
  out: 0,
  cancelled: i.voidedAt ? i.voidReason || "Removed" : "",
});

const fromExpense = (e) => ({
  _id: e._id,
  kind: "expense",
  date: e.expenseDate,
  title: e.title,
  category: e.category,
  flat: "",
  party: e.vendor,
  method: e.paymentMethod,
  reference: e.reference,
  note: e.description,
  receipt: e.receipt ? { _id: e.receipt._id, originalName: e.receipt.originalName } : null,
  was: e.history?.length ? e.history[0].amount : null,
  in: 0,
  out: e.amount,
  cancelled: e.voidedAt ? e.voidReason || "Removed" : "",
});

const build = async (now = new Date()) => {
  const [settings, payments, incomes, expenses] = await Promise.all([
    Setting.findOne({ key: "app" }).select("+opening").populate("opening.by", "name"),
    Payment.find({ type: "maintenance", status: { $in: ["completed", "reversed"] } }),
    Income.find(),
    Expense.find().populate("receipt", "originalName"),
  ]);
  const opening = settings?.opening?.date ? settings.opening : null;
  const from = opening ? dayOf(opening.date) : "";

  const all = [...payments.map(fromMaintenance), ...incomes.map(fromIncome), ...expenses.map(fromExpense)]
    .map((e) => ({ ...e, day: dayOf(e.date), period: periodOf(e.date) }))
    .sort((a, b) => a.day.localeCompare(b.day) || String(a._id).localeCompare(String(b._id)));
  // Anything dated before the opening date is already inside the opening amount.
  const entries = all.filter((e) => e.day >= from);

  let running = opening?.amount || 0;
  for (const entry of entries) {
    if (!entry.cancelled) running = round(running + entry.in - entry.out);
    entry.balance = running;
  }

  const current = periodOf(now);
  const first = opening ? periodOf(opening.date) : entries[0]?.period || current;
  const last = [current, first, entries.at(-1)?.period || current].sort().at(-1);
  const months = [];
  let carried = opening?.amount || 0;
  for (let period = first; period <= last; period = addMonths(period, 1)) {
    const live = entries.filter((e) => e.period === period && !e.cancelled);
    const received = sum(live, (e) => e.in);
    const spent = sum(live, (e) => e.out);
    const closing = round(carried + received - spent);
    months.push({ period, label: periodLabel(period), opening: carried, received, spent, closing });
    carried = closing;
  }

  return {
    opening: opening && { amount: opening.amount, date: opening.date, reason: opening.reason, by: opening.by?.name || "", at: opening.at },
    balance: carried,
    totals: { received: sum(months, (m) => m.received), spent: sum(months, (m) => m.spent) },
    months,
    entries,
    beforeOpening: all.length - entries.length,
  };
};

const balance = async () => (await build()).balance;

/** To tell whoever saves an entry that the opening amount already covers it. */
const openingNote = async (date) => {
  const settings = await Setting.findOne({ key: "app" }).select("+opening");
  const from = settings?.opening?.date;
  if (!from || dayOf(date) >= dayOf(from)) return undefined;
  return `It is dated before the opening balance (${niceDay(from)}), so the balance does not change.`;
};

module.exports = { build, balance, openingNote };
