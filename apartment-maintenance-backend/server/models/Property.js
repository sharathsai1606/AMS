const mongoose = require("mongoose");

const propertySchema = new mongoose.Schema(
  {
    block: { type: String, default: "", trim: true, uppercase: true },
    flatNumber: { type: String, required: true, trim: true, uppercase: true },
    floor: { type: Number, default: 0 },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    ownerOccupied: { type: Boolean, default: false },
    monthlyMaintenance: { type: Number, default: 0, min: 0 },
    monthlyRent: { type: Number, default: 0, min: 0 },
    details: { type: String, default: "" },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

propertySchema.index({ block: 1, flatNumber: 1 }, { unique: true });

module.exports = mongoose.model("Property", propertySchema);
