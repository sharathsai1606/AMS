const mongoose = require("mongoose");

const ref = (name) => ({ type: mongoose.Schema.Types.ObjectId, ref: name, required: true });

const tenancySchema = new mongoose.Schema(
  {
    property: ref("Property"),
    tenant: ref("User"),
    owner: ref("User"),
    rent: { type: Number, required: true, min: 0 },
    dueDay: { type: Number, default: 5, min: 1, max: 31 },
    startDate: { type: Date, default: Date.now },
    endDate: { type: Date, default: null },
    status: { type: String, enum: ["active", "ended"], default: "active" },
  },
  { timestamps: true }
);

// One active tenancy per flat, and one per tenant.
tenancySchema.index({ property: 1 }, { unique: true, partialFilterExpression: { status: "active" } });
tenancySchema.index({ tenant: 1 }, { unique: true, partialFilterExpression: { status: "active" } });
tenancySchema.index({ owner: 1, status: 1 });

module.exports = mongoose.model("Tenancy", tenancySchema);
