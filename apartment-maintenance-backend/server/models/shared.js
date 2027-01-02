const mongoose = require("mongoose");

const ObjectId = mongoose.Schema.Types.ObjectId;

const commentSchema = new mongoose.Schema({
  text: { type: String, required: true },
  author: { type: ObjectId, ref: "User" },
  role: { type: String, enum: ["tenant", "owner", "admin", "staff"] },
  createdAt: { type: Date, default: Date.now },
});

module.exports = { ObjectId, commentSchema };
