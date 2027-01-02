// Legacy collection from the first version of the app. Read-only: kept so that
// existing history is not lost. New charges live in MaintenanceRecord.
const mongoose = require("mongoose");

const maintenanceSchema = new mongoose.Schema(
  {
    flatNumber: { type: String, required: true },
    month: { type: String, required: true },
    amount: { type: Number, required: true },
    paid: { type: Boolean, default: false },
    dueDate: { type: Date, required: true },
    remarks: { type: String, default: "" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Maintenance", maintenanceSchema);
