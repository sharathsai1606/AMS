// Read-only report of broken references, e.g. disputes whose "against" account
// no longer exists (the cause of "Against: N/A").
const mongoose = require("mongoose");
const env = require("../config/env");
const connectDB = require("../config/db");
const Dispute = require("../models/Dispute");
const Complaint = require("../models/Complaint");
const MaintenanceRecord = require("../models/MaintenanceRecord");
const User = require("../models/User");

const findIssues = async () => {
  const users = new Set((await User.find().distinct("_id")).map(String));
  const issues = [];
  const check = async (Model, field, label) => {
    for (const doc of await Model.find().select(field).lean()) {
      if (!doc[field]) issues.push(`${label} ${doc._id}: "${field}" is empty`);
      else if (!users.has(String(doc[field]))) issues.push(`${label} ${doc._id}: "${field}" points to missing user ${doc[field]}`);
    }
  };
  await check(Dispute, "against", "Dispute");
  await check(Dispute, "raisedBy", "Dispute");
  await check(Complaint, "raisedBy", "Complaint");
  await check(MaintenanceRecord, "ownerId", "Maintenance record");
  return issues;
};

module.exports = findIssues;

if (require.main === module) {
  (async () => {
    env.assertRequired();
    await connectDB(env.mongoUri);
    const issues = await findIssues();
    console.log(issues.length ? issues.join("\n") : "No broken references found");
  })()
    .catch((err) => {
      console.error(err.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}
