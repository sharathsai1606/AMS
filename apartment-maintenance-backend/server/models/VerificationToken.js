const mongoose = require("mongoose");

const verificationTokenSchema = new mongoose.Schema({
  email: String,
  token: String,
  expiresAt: Date
});

module.exports = mongoose.model("VerificationToken", verificationTokenSchema);
