const mongoose = require("mongoose");

// Money held at the start of `date`; the accounts count from there.
const opening = new mongoose.Schema(
  { amount: Number, date: Date, reason: String, by: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, at: Date },
  { _id: false }
);

const settingSchema = new mongoose.Schema(
  {
    key: { type: String, default: "app", unique: true },
    apartmentName: { type: String, default: "SV Prime" },
    supportEmail: { type: String, default: "" },
    supportPhone: { type: String, default: "" },
    defaultMaintenanceAmount: { type: Number, default: 0, min: 0 },
    // Members only, so never returned with the general settings.
    opening: { type: opening, default: null, select: false },
    openingHistory: { type: [opening], select: false },
    defaultRentDueDay: { type: Number, default: 5, min: 1, max: 31 },
    slaHours: {
      Urgent: { type: Number, default: 24 },
      High: { type: Number, default: 48 },
      Medium: { type: Number, default: 96 },
      Low: { type: Number, default: 168 },
    },
  },
  { timestamps: true }
);

const Setting = mongoose.model("Setting", settingSchema);

Setting.current = async () =>
  (await Setting.findOne({ key: "app" })) ||
  Setting.findOneAndUpdate({ key: "app" }, {}, { upsert: true, returnDocument: "after", setDefaultsOnInsert: true });

module.exports = Setting;
