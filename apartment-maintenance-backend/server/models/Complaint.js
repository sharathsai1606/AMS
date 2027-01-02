const mongoose = require("mongoose");
const { ObjectId, commentSchema } = require("./shared");

const STATUSES = ["Pending", "Escalated to Admin", "Assigned", "In Progress", "Resolved", "Closed"];
const CATEGORIES = ["General", "Noise", "Neighbour", "Plumbing", "Electrical", "Water supply",
  "Lift", "Parking", "Security", "Cleaning", "Billing", "Other"];

const complaintSchema = new mongoose.Schema(
  {
    complaintNo: { type: String },
    title: { type: String, required: true, trim: true },
    description: String,
    category: { type: String, enum: CATEGORIES, default: "General" },
    priority: { type: String, enum: ["Low", "Medium", "High"], default: "Low" },
    status: { type: String, enum: STATUSES, default: "Pending", index: true },
    flatNumber: { type: String, required: true, index: true },
    property: { type: ObjectId, ref: "Property", default: null, index: true },
    issueDate: { type: Date },
    image: { type: String },
    attachments: [{ type: ObjectId, ref: "Document" }],
    raisedBy: { type: ObjectId, ref: "User", required: true, index: true },
    assignee: { type: ObjectId, ref: "User", default: null },
    tenantResolution: { type: String, enum: ["yes", "no", null], default: null },
    resolvedAt: { type: Date, default: null },
    comments: [commentSchema],
    history: [
      { at: { type: Date, default: Date.now }, by: { type: ObjectId, ref: "User" }, action: String },
    ],
    forwardedToAdmin: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const Complaint = mongoose.model("Complaint", complaintSchema);
Complaint.STATUSES = STATUSES;
Complaint.CATEGORIES = CATEGORIES;
module.exports = Complaint;
