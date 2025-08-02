const mongoose = require("mongoose");

const scheduleSchema = new mongoose.Schema(
  {
    month: { type: String, required: true },
    amount: { type: Number, required: true },
    dueDate: { type: Date, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("MaintenanceSchedule", scheduleSchema);
