// server/controllers/maintenanceController.js
const Maintenance = require("../models/Maintenance");

// Add a new maintenance record
exports.createMaintenance = async (req, res) => {
  try {
    const { flatNumber, month, amount, paid, dueDate, remarks } = req.body;

    const newRecord = new Maintenance({
      flatNumber,
      month,
      amount,
      paid,
      dueDate,
      remarks,
    });

    const savedRecord = await newRecord.save();
    res.status(201).json(savedRecord);
  } catch (error) {
    res.status(500).json({ error: "Failed to create maintenance record" });
  }
};

// Get all maintenance records
exports.getAllMaintenance = async (req, res) => {
  try {
    const records = await Maintenance.find().sort({ createdAt: -1 });
    res.status(200).json(records);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch maintenance records" });
  }
};

// Get a specific maintenance record by ID
exports.getMaintenanceById = async (req, res) => {
  try {
    const record = await Maintenance.findById(req.params.id);
    if (!record) {
      return res.status(404).json({ error: "Maintenance record not found" });
    }
    res.status(200).json(record);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch maintenance record" });
  }
};

// Update a maintenance record
exports.updateMaintenance = async (req, res) => {
  try {
    const updated = await Maintenance.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ error: "Maintenance record not found" });
    }
    res.status(200).json(updated);
  } catch (error) {
    res.status(500).json({ error: "Failed to update maintenance record" });
  }
};

// Delete a maintenance record
exports.deleteMaintenance = async (req, res) => {
  try {
    const deleted = await Maintenance.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: "Maintenance record not found" });
    }
    res
      .status(200)
      .json({ message: "Maintenance record deleted successfully" });
  } catch (error) {
    res.status(500).json({ error: "Failed to delete maintenance record" });
  }
};
