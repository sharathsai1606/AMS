const User = require("../models/User.js");
const Complaint = require("../models/Complaint.js");
const TenantPayment = require("../models/TenantPayment.js");

// GET /api/owner/dashboard
const getOwnerDashboard = async (req, res) => {
  try {
    if (!req.user || req.user.role !== "owner") {
      return res.status(403).json({ message: "Access denied. Owner only." });
    }

    // Get owner's flat numbers
    const flatNumbers = req.user.flatNumber.split(",").map((f) => f.trim());

    // Get all tenants in these flats
    const tenants = await User.find({
      role: "tenant",
      flatNumber: { $in: flatNumbers },
    });
    const tenantMap = {};
    tenants.forEach((t) => {
      tenantMap[t.flatNumber] = t.name;
    });

    const units = flatNumbers.map((flat) => ({
      flat,
      tenant: tenantMap[flat] || "Vacant",
    }));

    // Get complaints raised by tenants in these flats
    const complaintsRaw = await Complaint.find({
      flatNumber: { $in: flatNumbers },
    }).populate("raisedBy", "name email");

    // Format complaints to include flat number and tenant info
    const complaints = complaintsRaw.map((c) => ({
      id: c._id,
      flat: c.flatNumber,
      title: c.title,
      description: c.description,
      status: c.status,
      raisedBy: c.raisedBy
        ? {
            name: c.raisedBy.name,
            email: c.raisedBy.email,
          }
        : null,
    }));

    res.status(200).json({
      units,
      complaints,
    });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
};

// GET /api/owner/tenants-and-flats
const getTenantsAndFlats = async (req, res) => {
  try {
    if (!req.user || req.user.role !== "owner") {
      return res.status(403).json({ message: "Access denied. Owner only." });
    }

    const flatNumbers = req.user.flatNumber.split(",").map((f) => f.trim());

    const tenants = await User.find({
      role: "tenant",
      flatNumber: { $in: flatNumbers },
    });

    res.status(200).json({
      flats: flatNumbers,
      tenants: tenants.map((t) => ({ name: t.name, flat: t.flatNumber })),
    });
  } catch (err) {
    res
      .status(500)
      .json({ message: "Failed to fetch data", error: err.message });
  }
};

const getTenantPaymentDetails = async (req, res) => {
  try {
    const { tenantName, flatNumber } = req.params;

    let record;

    // Check by tenantName
    if (tenantName) {
      record = await TenantPayment.findOne({ name: tenantName });
    } else if (flatNumber) {
      record = await TenantPayment.findOne({ flat: flatNumber });
    }

    if (record) {
      return res.json({
        name: record.name,
        flat: record.flat,
        rent: record.rent,
        dueDate: record.dueDate,
      });
    }

    // fallback to user model
    const fallbackUser = await User.findOne(
      flatNumber
        ? { flatNumber, role: "tenant" }
        : { name: tenantName, role: "tenant" }
    );

    if (fallbackUser) {
      return res.json({
        name: fallbackUser.name,
        flat: fallbackUser.flatNumber,
        rent: "",
        dueDate: "",
      });
    }

    return res.status(404).json({ message: "Tenant not found" });
  } catch (err) {
    console.error("Error in getTenantPaymentDetails:", err);
    res.status(500).json({ message: "Server error" });
  }
};

module.exports = {
  getOwnerDashboard,
  getTenantsAndFlats,
  getTenantPaymentDetails,
};
