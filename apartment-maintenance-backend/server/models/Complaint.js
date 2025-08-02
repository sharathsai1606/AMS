const mongoose = require("mongoose");
const complaintSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    description: String,
    priority: { type: String, enum: ["Low", "Medium", "High"], default: "Low" },
    status: {
      type: String,
      enum: ["Pending", "Escalated to Admin", "Assigned","In Progress", "Resolved"], // or more as needed
      default: "Pending"
    },
    flatNumber: { type: String, required: true },
    issueDate: { type: Date }, // ✅ Add this
    image: { type: String },   // ✅ Optional image file name or path
    raisedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    comments: [
      {
        text: { type: String, required: true },
        author: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        role: { type: String, enum: ["tenant", "owner", "admin"] },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    forwardedToAdmin: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Complaint", complaintSchema);
