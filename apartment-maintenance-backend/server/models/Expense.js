const mongoose = require("mongoose");
const { ObjectId } = require("./shared");

const CATEGORIES = ["Electricity", "Water", "Security", "Housekeeping", "Lift maintenance",
  "Repairs", "Staff salaries", "Common area expenses", "Other"];
const METHODS = ["Cash", "Bank transfer", "UPI", "Cheque", "Card", "Other"];

const expenseSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    category: { type: String, enum: CATEGORIES, required: true },
    amount: { type: Number, required: true, min: 0 },
    expenseDate: { type: Date, required: true, index: true },
    vendor: { type: String, default: "" },
    description: { type: String, default: "" },
    paymentMethod: { type: String, enum: METHODS, default: "Bank transfer" },
    reference: { type: String, default: "" },
    receipt: { type: ObjectId, ref: "Document", default: null },
    createdBy: { type: ObjectId, ref: "User", required: true },
    voidedAt: { type: Date, default: null }, // expenses are voided, never deleted
    voidReason: { type: String, default: "" },
    // Earlier amounts, shown to members so an edit is never silent.
    history: [new mongoose.Schema({ amount: Number, at: Date, by: { type: ObjectId, ref: "User" } }, { _id: false })],
  },
  { timestamps: true }
);

const Expense = mongoose.model("Expense", expenseSchema);
Object.assign(Expense, { CATEGORIES, METHODS });
module.exports = Expense;
