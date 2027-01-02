const Notification = require("../models/Notification");
const User = require("../models/User");

/** Creates one notification per distinct recipient. `except` skips the person who acted. */
const notify = async (recipients, data, { except } = {}) => {
  const ids = [...new Set([].concat(recipients).filter(Boolean).map((r) => String(r._id || r)))].filter(
    (id) => id !== String(except || "")
  );
  if (!ids.length) return;
  try {
    await Notification.insertMany(ids.map((recipient) => ({ ...data, recipient })), { ordered: false });
  } catch (err) {
    // Duplicate dedupeKey means it was already sent; anything else must not fail the request.
    if (err.code !== 11000) console.error("Notification error:", err.message);
  }
};

const adminIds = async () => (await User.find({ role: "admin", isActive: { $ne: false } }).select("_id")).map((u) => u._id);

const notifyAdmins = async (data, options) => notify(await adminIds(), data, options);

module.exports = { notify, notifyAdmins };
