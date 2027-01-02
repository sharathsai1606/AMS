const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const two = (n) => String(n).padStart(2, "0");

/** Indian grouping (12,34,567), with paise only when there are any. */
export const money = (value) => {
  if (value === null || value === undefined || value === "") return "—";
  const n = Number(value);
  const [whole, paise] = Math.abs(n).toFixed(Number.isInteger(n) ? 0 : 2).split(".");
  const head = whole.slice(0, -3).replace(/\B(?=(\d{2})+$)/g, ",");
  return `${n < 0 ? "-" : ""}₹${head ? `${head},` : ""}${whole.slice(-3)}${paise ? `.${paise}` : ""}`;
};

export const date = (value) => {
  if (!value) return "—";
  const d = new Date(value);
  return `${two(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

export const dateTime = (value) => {
  if (!value) return "—";
  const d = new Date(value);
  return `${two(d.getDate())} ${MONTHS[d.getMonth()]}, ${two(d.getHours())}:${two(d.getMinutes())}`;
};

/** YYYY-MM-DD on the phone's calendar. */
export const day = (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

export const thisMonth = () => day().slice(0, 7);

export const shiftMonth = (period, by) => {
  const [y, m] = period.split("-").map(Number);
  return day(new Date(y, m - 1 + by, 1)).slice(0, 7);
};

export const monthLabel = (period) => {
  const [y, m] = period.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
};

export const methodName = (method) =>
  ({ upi: "UPI", paypal: "PayPal" })[String(method || "").toLowerCase()] ||
  String(method || "").replace(/^\w/, (c) => c.toUpperCase());
