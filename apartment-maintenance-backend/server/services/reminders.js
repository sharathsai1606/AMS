const env = require("../config/env");
const Tenancy = require("../models/Tenancy");
const { balanceOf } = require("./maintenance");
const MaintenanceRecord = require("../models/MaintenanceRecord");
const MaintenanceRequest = require("../models/MaintenanceRequest");
const { notify, notifyAdmins } = require("./notify");
const { rentSchedule, unpaidMonths } = require("./rent");

const DAY = 86400000;

/** Safe to run repeatedly: every notification carries a dedupe key. */
const runReminders = async (now = new Date()) => {
  const soon = new Date(now.getTime() + 3 * DAY);

  const rented = env.features.rent ? await Tenancy.find({ status: "active" }) : [];
  for (const tenancy of rented) {
    for (const month of unpaidMonths(await rentSchedule(tenancy, now))) {
      if (month.dueDate > soon) continue;
      await notify(tenancy.tenant, {
        type: "payment_due",
        title: "Rent payment due",
        message: `Rent for ${month.label} is ${month.status === "overdue" ? "overdue" : "due soon"}.`,
        relatedEntityType: "Payment",
        dedupeKey: `rent:${tenancy._id}:${month.period}:${month.status}`,
      });
    }
  }

  const records = await MaintenanceRecord.find({ paid: false }).populate("scheduleId");
  for (const record of records) {
    if (!record.scheduleId || record.scheduleId.dueDate > soon) continue;
    await notify(record.ownerId, {
      type: "payment_due",
      title: "Maintenance fee due",
      message: `₹${balanceOf(record)} for ${record.scheduleId.month} (flat ${record.flatNumber}) is awaiting payment.`,
      relatedEntityId: record._id,
      relatedEntityType: "MaintenanceRecord",
      dedupeKey: `maint:${record._id}`,
    });
  }

  const overdue = await MaintenanceRequest.find({
    status: { $nin: ["Resolved", "Closed"] },
    expectedResolutionAt: { $lt: now },
  });
  for (const request of overdue) {
    await notifyAdmins({
      type: "request_overdue",
      title: "Maintenance request overdue",
      message: `${request.requestNo} "${request.title}" has passed its expected resolution date.`,
      relatedEntityId: request._id,
      relatedEntityType: "MaintenanceRequest",
      dedupeKey: `overdue:${request._id}:${request.expectedResolutionAt.getTime()}`,
    });
  }
};

module.exports = { runReminders };
