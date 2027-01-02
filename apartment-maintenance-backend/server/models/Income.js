const mongoose = require("mongoose");
const { ObjectId } = require("./shared");
const Expense = require("./Expense");

// Money received that is not a flat's maintenance: bank interest, a hall fee, a donation.
const incomeSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0 },
    incomeDate: { type: Date, required: true, index: true },
    source: { type: String, default: "" },
    method: { type: String, enum: Expense.METHODS, default: "UPI" },
    reference: { type: String, default: "" },
    createdBy: { type: ObjectId, ref: "User", required: true },
    voidedAt: { type: Date, default: null }, // voided, never deleted
    voidReason: { type: String, default: "" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Income", incomeSchema);
