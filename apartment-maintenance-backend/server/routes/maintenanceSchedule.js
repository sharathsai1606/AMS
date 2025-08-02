const express = require("express");
const router = express.Router();
const controller = require("../controllers/maintenanceScheduleController");

router.post("/generate", controller.createScheduleAndRecords);

module.exports = router;
