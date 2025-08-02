const express = require("express");
const router = express.Router();
const mongoose = require("mongoose");
const MaintenanceRecord = require("../models/MaintenanceRecord");

router.get("/", async (req, res) => {
  try {
    const { ownerId, scheduleId } = req.query;
    const filter = {};

    // Validate and include only if ownerId is a valid ObjectId
    if (ownerId && mongoose.Types.ObjectId.isValid(ownerId)) {
      filter.ownerId = ownerId;
    }

    if (scheduleId && mongoose.Types.ObjectId.isValid(scheduleId)) {
      filter.scheduleId = scheduleId;
    }

    const records = await MaintenanceRecord.find(filter).populate("scheduleId");
    res.json(records);
  } catch (err) {
    console.error("Error fetching maintenance records:", err);
    res
      .status(500)
      .json({ error: "Internal Server Error", message: err.message });
  }
});
router.put("/:id/mark-paid", async (req, res) => {
  try {
    const updated = await MaintenanceRecord.findByIdAndUpdate(
      req.params.id,
      { paid: true },
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ message: "Record not found" });
    }
    res.json({ message: "Marked as paid", record: updated });
  } catch (err) {
    console.error("Error marking as paid:", err);
    res
      .status(500)
      .json({ message: "Internal server error", error: err.message });
  }
});


module.exports = router;
