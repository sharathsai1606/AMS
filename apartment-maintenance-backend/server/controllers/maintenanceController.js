// Read-only access to the legacy "Maintenance" collection.
const Maintenance = require("../models/Maintenance");
const { notFound, HttpError } = require("../utils/http");

exports.getAllMaintenance = async (req, res) => res.json(await Maintenance.find().sort({ createdAt: -1 }).limit(1000));

exports.getMaintenanceById = async (req, res) => {
  const record = await Maintenance.findById(req.params.id);
  if (!record) throw notFound("Maintenance record");
  res.json(record);
};

exports.retired = () => {
  throw new HttpError(410, "This endpoint was retired. Use maintenance schedules and records instead.");
};
