const mongoose = require("mongoose");
const { ObjectId, commentSchema } = require("./shared");

const STATUSES = ["Open", "In Review", "Resolved", "Rejected"];
// Copy of the person's name at filing time, so history stays readable if the
// account record is ever removed outside the application.
const snapshot = new mongoose.Schema({ name: String, flatNumber: String }, { _id: false });

const disputeSchema = new mongoose.Schema(
  {
    complaint: { type: ObjectId, ref: "Complaint", default: null },
    flatNumber: { type: String, required: true },
    raisedBy: { type: ObjectId, ref: "User", required: true, index: true },
    against: { type: ObjectId, ref: "User", required: true, index: true },
    raisedBySnapshot: snapshot,
    againstSnapshot: snapshot,
    description: { type: String, required: true, trim: true },
    status: { type: String, enum: STATUSES, default: "Open", index: true },
    comments: [commentSchema],
  },
  { timestamps: true }
);

const Dispute = mongoose.model("Dispute", disputeSchema);
Dispute.STATUSES = STATUSES;
module.exports = Dispute;
