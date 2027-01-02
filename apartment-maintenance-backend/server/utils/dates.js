const env = require("../config/env");

const MONTHS = ["January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December"];

const inZone = new Intl.DateTimeFormat("en-CA", { timeZone: env.timezone, year: "numeric", month: "2-digit", day: "2-digit" });

/**
 * "YYYY-MM-DD" as the apartment sees it. A value at exactly midnight UTC is a
 * date picked in a form, so it already names the right day.
 */
const dayOf = (date = new Date()) => {
  const d = new Date(date);
  return d.getTime() % 86400000 === 0 ? d.toISOString().slice(0, 10) : inZone.format(d);
};

const periodOf = (date = new Date()) => dayOf(date).slice(0, 7);

/** "10 Feb 2027", for messages people read. */
const niceDay = (date) =>
  new Date(dayOf(date)).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const periodLabel = (period) => {
  const [y, m] = period.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
};

/** Accepts "2026-08" or "August 2026"; returns "YYYY-MM" or null. */
const parsePeriod = (value) => {
  const text = String(value || "").trim();
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(text)) return text;
  const match = text.match(/^([A-Za-z]+)\s+(\d{4})$/);
  if (!match) return null;
  const index = MONTHS.findIndex((m) => m.toLowerCase().startsWith(match[1].toLowerCase()));
  return index < 0 || match[1].length < 3 ? null : `${match[2]}-${String(index + 1).padStart(2, "0")}`;
};

const addMonths = (period, n) => {
  const [y, m] = period.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};

/** Last `count` periods, oldest first, ending with the current month. */
const recentPeriods = (count, now = new Date()) => {
  const current = periodOf(now);
  return Array.from({ length: count }, (_, i) => addMonths(current, i - count + 1));
};

const dueDateFor = (period, dueDay) => {
  const [y, m] = period.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1, Math.min(dueDay, lastDay)));
};

const startOfDay = (date = new Date()) => {
  const d = new Date(date);
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

module.exports = { dayOf, niceDay, periodOf, periodLabel, parsePeriod, addMonths, recentPeriods, dueDateFor, startOfDay };
