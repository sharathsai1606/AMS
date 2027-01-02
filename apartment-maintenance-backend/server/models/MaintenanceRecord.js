const mongoose = require("mongoose");
const { ObjectId } = require("./shared");

const recordSchema = new mongoose.Schema(
  {
    scheduleId: { type: ObjectId, ref: "MaintenanceSchedule", required: true },
    flatNumber: { type: String, required: true },
    property: { type: ObjectId, ref: "Property", default: null },
    ownerId: { type: ObjectId, ref: "User", index: true },
    amount: { type: Number, min: 0 }, // older records fall back to the schedule amount
    // Sum of completed payments. Records from before part payments have none.
    paidAmount: { type: Number, min: 0 },
    // Every change to what a flat was charged, so the reason stays on record.
    adjustments: [
      new mongoose.Schema(
        { from: Number, to: Number, reason: String, by: { type: ObjectId, ref: "User" }, at: Date },
        { _id: false }
      ),
    ],
    paid: { type: Boolean, default: false },
    paidDate: { type: Date },
    paymentReference: { type: String, default: "" },
    paymentMethod: { type: String, default: "" },
  },
  { timestamps: true }
);

recordSchema.index({ scheduleId: 1, ownerId: 1, flatNumber: 1 }, { unique: true });

module.exports = mongoose.model("MaintenanceRecord", recordSchema);
