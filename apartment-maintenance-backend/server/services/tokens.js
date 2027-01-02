const crypto = require("crypto");

const hashToken = (raw) => crypto.createHash("sha256").update(String(raw)).digest("hex");

/** The raw value goes in the email; only its hash is stored. */
const newToken = () => {
  const raw = crypto.randomBytes(32).toString("hex");
  return { raw, hash: hashToken(raw) };
};

module.exports = { hashToken, newToken };
