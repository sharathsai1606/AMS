const mongoose = require("mongoose");
const { ObjectId } = require("./shared");

const CATEGORIES = ["Plumbing", "Electrical", "Water supply", "Lift", "Parking", "Security",
  "Cleaning", "Civil repairs", "Common area maintenance", "Other"];
const PRIORITIES = ["Low", "Medium", "High", "Urgent"];
const STATUSES = ["Submitted", "Under Review", "Assigned", "In Progress", "Resolved", "Closed"];

const timelineSchema = new mongoose.Schema({
  at: { type: Date, default: Date.now },
  by: { type: ObjectId, ref: "User" },
  type: { type: String, enum: ["status", "comment", "note", "update"], default: "update" },
  text: { type: String, required: true },
});

const requestSchema = new mongoose.Schema(
  {
    requestNo: { type: String, required: true, unique: true },
    raisedBy: { type: ObjectId, ref: "User", required: true, index: true },
    property: { type: ObjectId, ref: "Property", required: true, index: true },
    flatNumber: { type: String, required: true },
    category: { type: String, enum: CATEGORIES, required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    priority: { type: String, enum: PRIORITIES, default: "Medium" },
    preferredVisitTime: { type: String, default: "" },
    attachments: [{ type: ObjectId, ref: "Document" }],
    completionImages: [{ type: ObjectId, ref: "Document" }],
    assignee: { type: ObjectId, ref: "User", default: null, index: true },
    acceptedAt: { type: Date, default: null },
    status: { type: String, enum: STATUSES, default: "Submitted", index: true },
    slaHours: { type: Number, required: true },
    expectedResolutionAt: { type: Date, required: true },
    escalatedAt: { type: Date, default: null },
    resolutionNotes: { type: String, default: "" },
    resolvedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
    reopenCount: { type: Number, default: 0 },
    timeline: [timelineSchema],
  },
  { timestamps: true }
);

const MaintenanceRequest = mongoose.model("MaintenanceRequest", requestSchema);
Object.assign(MaintenanceRequest, { CATEGORIES, PRIORITIES, STATUSES });
module.exports = MaintenanceRequest;
