const mongoose = require("mongoose");
const { ObjectId } = require("./shared");

const CATEGORIES = ["rental_agreement", "tenant_document", "complaint_attachment",
  "maintenance_image", "completion_image", "expense_receipt"];

const documentSchema = new mongoose.Schema(
  {
    uploadedBy: { type: ObjectId, ref: "User", required: true },
    sharedWith: [{ type: ObjectId, ref: "User" }],
    category: { type: String, enum: CATEGORIES, required: true },
    title: { type: String, default: "" },
    originalName: { type: String, required: true },
    storedName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    relatedType: { type: String, enum: ["", "Complaint", "MaintenanceRequest", "Expense", "Tenancy"], default: "" },
    relatedId: { type: ObjectId, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const Doc = mongoose.model("Document", documentSchema);
Doc.CATEGORIES = CATEGORIES;
module.exports = Doc;
