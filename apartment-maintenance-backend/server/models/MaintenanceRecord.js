const mongoose = require("mongoose");

const recordSchema = new mongoose.Schema(
  {
    scheduleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MaintenanceSchedule",
      required: true,
    },
    flatNumber: { type: String, required: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    paid: { type: Boolean, default: false },
    paidDate: { type: Date },
  },
  { timestamps: true }
);

module.exports = mongoose.model("MaintenanceRecord", recordSchema);
