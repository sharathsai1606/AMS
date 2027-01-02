/** Rupee sums kept to whole paise. */
const round = (n) => Math.round((Number(n) || 0) * 100) / 100;

const sum = (list, pick = (x) => x) => round(list.reduce((total, x) => total + pick(x), 0));

module.exports = { round, sum };
