// Legacy rent table, replaced by Tenancy. Read only by scripts/migrate.js.
const mongoose = require("mongoose");

const tenantPaymentSchema = new mongoose.Schema({
  name: { type: String, required: true },
  flat: { type: String, required: true, unique: true },
  rent: { type: Number, required: true },
  dueDate: { type: Date, required: true },
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
});

module.exports = mongoose.model("TenantPayment", tenantPaymentSchema);
