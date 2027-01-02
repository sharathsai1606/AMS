const mongoose = require("mongoose");
const { ObjectId } = require("./shared");

const notificationSchema = new mongoose.Schema(
  {
    recipient: { type: ObjectId, ref: "User", required: true },
    type: { type: String, required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    relatedEntityId: { type: ObjectId, default: null },
    relatedEntityType: { type: String, default: "" },
    isRead: { type: Boolean, default: false },
    dedupeKey: { type: String },
  },
  { timestamps: true }
);

notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index(
  { recipient: 1, dedupeKey: 1 },
  { unique: true, partialFilterExpression: { dedupeKey: { $type: "string" } } }
);

module.exports = mongoose.model("Notification", notificationSchema);
