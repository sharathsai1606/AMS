// server/routes/maintenance.js
const express = require("express");
const router = express.Router();
const maintenanceController = require("../controllers/maintenanceController");

// Create a new maintenance fee record
router.post("/", maintenanceController.createMaintenance);

// Get all maintenance records
router.get("/", maintenanceController.getAllMaintenance);

// Get single record by ID
router.get("/:id", maintenanceController.getMaintenanceById);

// Update a maintenance record
router.put("/:id", maintenanceController.updateMaintenance);

// Delete a maintenance record
router.delete("/:id", maintenanceController.deleteMaintenance);

module.exports = router;
