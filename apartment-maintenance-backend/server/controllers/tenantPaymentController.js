const TenantPayment = require("../models/TenantPayment.js");

// @desc Create a new tenant payment record
// @route POST /api/tenants
const createTenantPayment = async (req, res) => {
  try {
    const { name, flat, rent, dueDate } = req.body;

    if (!name || !flat || !rent || !dueDate) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const existing = await TenantPayment.findOne({ flat });
    if (existing) {
      return res
        .status(409)
        .json({ message: "Tenant already exists for this flat" });
    }

    const newTenant = new TenantPayment({
      name,
      flat,
      rent,
      dueDate,
      ownerId: req.user._id, // assuming you use auth middleware
    });

    await newTenant.save();
    res.status(201).json(newTenant);
  } catch (err) {
    res
      .status(500)
      .json({ message: "Failed to create tenant", error: err.message });
  }
};

// @desc Get all tenants of the logged-in owner
// @route GET /api/tenants
const getTenantsByOwner = async (req, res) => {
  try {
    const tenants = await TenantPayment.find({ ownerId: req.user._id });
    res.status(200).json(tenants);
  } catch (err) {
    res
      .status(500)
      .json({ message: "Failed to fetch tenants", error: err.message });
  }
};

// @desc Update a tenant's rent or due date
// @route PUT /api/tenants/:flat
const updateTenantPayment = async (req, res) => {
  try {
    const { flat } = req.params;
    const { rent, dueDate } = req.body;

    const updatedTenant = await TenantPayment.findOneAndUpdate(
      { flat, ownerId: req.user._id },
      { rent, dueDate },
      { new: true }
    );

    if (!updatedTenant) {
      return res
        .status(404)
        .json({ message: "Tenant not found for this flat" });
    }

    res.status(200).json(updatedTenant);
  } catch (err) {
    res
      .status(500)
      .json({ message: "Failed to update tenant", error: err.message });
  }
};

// @desc Remove a tenant
// @route DELETE /api/tenants/:flat
const deleteTenant = async (req, res) => {
  try {
    const { flat } = req.params;

    const deleted = await TenantPayment.findOneAndDelete({
      flat,
      ownerId: req.user._id,
    });

    if (!deleted) {
      return res.status(404).json({ message: "Tenant not found" });
    }

    res.status(200).json({ message: "Tenant removed successfully" });
  } catch (err) {
    res
      .status(500)
      .json({ message: "Failed to delete tenant", error: err.message });
  }
};

const getTenantPaymentDetailsByName = async (req, res) => {
  try {
    const tenantName = req.params.tenantName;
    const payment = await TenantPayment.findOne({ name: tenantName });

    if (!payment) {
      return res.status(404).json({ message: "Payment details not found." });
    }

    res.json(payment);
  } catch (err) {
    console.error("Error fetching tenant payment details:", err);
    res.status(500).json({ message: "Server error" });
  }
};

module.exports = {
  createTenantPayment,
  getTenantsByOwner,
  updateTenantPayment,
  deleteTenant,
  getTenantPaymentDetailsByName,
};
