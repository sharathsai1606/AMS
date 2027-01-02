const mongoose = require("mongoose");

const ROLES = ["admin", "owner", "tenant", "staff"];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    // Display label only. Access is always derived from Property.owner and Tenancy.
    flatNumber: { type: String, default: "" },
    email: { type: String, required: true, unique: true, trim: true },
    phone: { type: String, required: true },
    password: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, default: "tenant", index: true },
    specialization: { type: String, default: "" },
    isVerified: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    tokenVersion: { type: Number, default: 0 },
    verificationToken: { type: String, default: null, select: false },
    verificationTokenExpires: { type: Date, default: null, select: false },
    resetPasswordToken: { type: String, default: null, select: false },
    resetPasswordExpires: { type: Date, default: null, select: false },
  },
  { timestamps: true }
);

userSchema.methods.toSafeJSON = function () {
  return {
    id: this._id,
    _id: this._id,
    name: this.name,
    email: this.email,
    phone: this.phone,
    role: this.role,
    flatNumber: this.flatNumber,
    specialization: this.specialization,
    isVerified: this.isVerified,
    isActive: this.isActive !== false,
    createdAt: this.createdAt,
  };
};

const User = mongoose.model("User", userSchema);
User.ROLES = ROLES;
module.exports = User;
