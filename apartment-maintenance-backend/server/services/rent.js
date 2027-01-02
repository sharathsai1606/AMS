const Payment = require("../models/Payment");
const { periodOf, addMonths, dueDateFor, periodLabel, startOfDay } = require("../utils/dates");

/** Month-by-month rent position for one tenancy, from its start to the current month. */
const rentSchedule = async (tenancy, now = new Date()) => {
  const payments = await Payment.find({ tenancy: tenancy._id, type: "rent", status: "completed" });
  const paid = new Map(payments.map((p) => [p.period, p]));
  const today = startOfDay(now);
  const current = periodOf(now);
  const end = tenancy.endDate ? periodOf(tenancy.endDate) : current;

  const months = [];
  let period = periodOf(tenancy.startDate);
  // Cap at five years so a mistyped start date cannot produce an endless list.
  if (period < addMonths(current, -59)) period = addMonths(current, -59);
  for (; period <= (end < current ? end : current); period = addMonths(period, 1)) {
    const dueDate = dueDateFor(period, tenancy.dueDay);
    const payment = paid.get(period);
    months.push({
      period,
      label: periodLabel(period),
      dueDate,
      amount: payment ? payment.amount : tenancy.rent,
      status: payment ? "paid" : dueDate < today ? "overdue" : "due",
      paymentId: payment?._id || null,
      paidAt: payment?.paidAt || null,
    });
  }
  return months;
};

const unpaidMonths = (months) => months.filter((m) => m.status !== "paid");

module.exports = { rentSchedule, unpaidMonths };
