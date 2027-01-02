const mongoose = require("mongoose");

const scheduleSchema = new mongoose.Schema(
  {
    month: { type: String, required: true }, // human label, e.g. "August 2026"
    period: { type: String }, // "YYYY-MM", monthly charges only (one per month)
    // One-off collections (a lift repair, say) sit beside the monthly charge.
    kind: { type: String, enum: ["monthly", "special"], default: "monthly" },
    chargePeriod: { type: String }, // "YYYY-MM" of a one-off collection
    amount: { type: Number, required: true, min: 0 },
    dueDate: { type: Date, required: true },
    useFlatAmounts: { type: Boolean, default: false },
  },
  { timestamps: true }
);

scheduleSchema.index({ period: 1 }, { unique: true, partialFilterExpression: { period: { $type: "string" } } });
// A named collection is billed once a month, even if two people submit it together.
scheduleSchema.index({ chargePeriod: 1, month: 1 }, { unique: true, partialFilterExpression: { chargePeriod: { $type: "string" } } });

module.exports = mongoose.model("MaintenanceSchedule", scheduleSchema);
