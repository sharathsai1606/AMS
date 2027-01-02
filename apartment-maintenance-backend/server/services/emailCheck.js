const axios = require("axios");
const env = require("../config/env");

/** Returns a rejection reason from Mailboxlayer, or null when acceptable or unavailable. */
const rejectionReason = async (email) => {
  if (!env.mailboxlayerKey || env.isTest) return null;
  try {
    const { data } = await axios.get("https://apilayer.net/api/check", {
      params: { access_key: env.mailboxlayerKey, email, smtp: 1, format: 1 },
      timeout: 6000,
    });
    if (data.success === false) return null; // quota or key problem: do not block sign-ups
    if (data.format_valid === false) return "Invalid email format";
    if (data.mx_found === false) return "Email domain cannot receive mail";
    if (data.disposable) return "Disposable email addresses are not allowed";
    return null;
  } catch (err) {
    console.warn("Mailboxlayer unavailable:", err.message);
    return null;
  }
};

module.exports = { rejectionReason };
