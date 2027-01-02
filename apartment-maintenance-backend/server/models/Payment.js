const mongoose = require("mongoose");
const { ObjectId } = require("./shared");

const paymentSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ["rent", "maintenance"], required: true },
    payer: { type: ObjectId, ref: "User", default: null, index: true },
    owner: { type: ObjectId, ref: "User", default: null, index: true },
    property: { type: ObjectId, ref: "Property", default: null },
    flatNumber: { type: String, default: "" },
    tenancy: { type: ObjectId, ref: "Tenancy", default: null },
    maintenanceRecord: { type: ObjectId, ref: "MaintenanceRecord", default: null },
    period: { type: String, default: "" }, // "YYYY-MM"
    title: { type: String, default: "" }, // what a maintenance payment was for
    // A wrong entry is reversed, never deleted.
    reversedAt: { type: Date, default: null },
    reversedBy: { type: ObjectId, ref: "User", default: null },
    reversalReason: { type: String, default: "" },
    amount: { type: Number, required: true, min: 0 }, // INR
    gatewayAmount: { type: String, default: "" },
    gatewayCurrency: { type: String, default: "" },
    method: { type: String, default: "paypal" },
    status: { type: String, enum: ["created", "pending", "completed", "failed", "reversed"], default: "created", index: true },
    orderId: { type: String },
    captureId: { type: String },
    reference: { type: String, default: "" },
    receiptNo: { type: String },
    paidAt: { type: Date, default: null },
    failureReason: { type: String, default: "" },
  },
  { timestamps: true }
);

const onlyStrings = (field) => ({ unique: true, partialFilterExpression: { [field]: { $type: "string" } } });
paymentSchema.index({ orderId: 1 }, onlyStrings("orderId"));
paymentSchema.index({ captureId: 1 }, onlyStrings("captureId"));
// A month of rent can only ever be completed once.
paymentSchema.index(
  { tenancy: 1, period: 1 },
  { unique: true, partialFilterExpression: { type: "rent", status: "completed" } }
);

module.exports = mongoose.model("Payment", paymentSchema);
