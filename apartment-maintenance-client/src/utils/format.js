const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const withPaise = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 });
const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });

export const money = (value) => {
  if (value === null || value === undefined || value === "") return "—";
  // Paise are shown when there are any, so totals never look wrong by a rupee.
  return (Number.isInteger(Number(value)) ? rupees : withPaise).format(value);
};
export const short = (value) => compact.format(value || 0);
export const date = (value) =>
  value ? new Date(value).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";
export const dateTime = (value) =>
  value
    ? new Date(value).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
    : "—";
/** For date inputs. A stored date is midnight UTC; "now" follows the device's clock. */
export const inputDate = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (d.getTime() % 86400000 === 0) return d.toISOString().slice(0, 10);
  const two = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};
export const titleCase = (text) => String(text || "").replace(/(^|[\s_])\w/g, (c) => c.toUpperCase()).replace(/_/g, " ");
const METHOD_NAMES = { upi: "UPI", paypal: "PayPal" };
export const methodName = (method) => METHOD_NAMES[String(method || "").toLowerCase()] || titleCase(method);
export const fileSize = (bytes) => (bytes > 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
