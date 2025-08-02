const MaintenanceSchedule = require("../models/MaintenanceSchedule");
const MaintenanceRecord = require("../models/MaintenanceRecord");
const User = require("../models/User");

exports.createScheduleAndRecords = async (req, res) => {
  try {
    const { month, amount, dueDate } = req.body;

    const schedule = await MaintenanceSchedule.create({
      month,
      amount,
      dueDate,
    });

    const owners = await User.find({ role: "owner" });

    const records = owners.map((owner) => ({
      scheduleId: schedule._id,
      flatNumber: owner.flatNumber,
      ownerId: owner._id,
    }));

    await MaintenanceRecord.insertMany(records);

    res.status(201).json({ message: "Schedule and records created", schedule });
  } catch (err) {
    res.status(500).json({ error: "Failed to create schedule and records" });
  }
};
