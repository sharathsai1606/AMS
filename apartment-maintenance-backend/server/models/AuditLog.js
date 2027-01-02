const mongoose = require("mongoose");
const { ObjectId } = require("./shared");

const auditSchema = new mongoose.Schema(
  {
    actor: { type: ObjectId, ref: "User", default: null },
    action: { type: String, required: true },
    entityType: { type: String, default: "" },
    entityId: { type: ObjectId, default: null },
    summary: { type: String, default: "" },
    ip: { type: String, default: "" },
  },
  { timestamps: true }
);

auditSchema.index({ createdAt: -1 });

module.exports = mongoose.model("AuditLog", auditSchema);
