const Complaint = require("../models/Complaint");
const access = require("../services/access");
const { withTenancies } = require("./propertyController");
const tenancies = require("./tenancyController");

const getOwnerDashboard = async (req, res) => {
  const units = await withTenancies(await access.ownedProperties(req.user._id));
  const complaints = await Complaint.find(await access.complaintScope(req.user))
    .sort({ createdAt: -1 })
    .limit(100)
    .populate("raisedBy", "name email");
  res.json({
    units: units.map((u) => ({ flat: u.label, tenant: u.tenancy?.tenant?.name || "Vacant" })),
    complaints: complaints.map((c) => ({
      id: c._id,
      flat: c.flatNumber,
      title: c.title,
      description: c.description,
      status: c.status,
      raisedBy: c.raisedBy ? { name: c.raisedBy.name, email: c.raisedBy.email } : null,
    })),
  });
};

const getTenantsAndFlats = async (req, res) => {
  const units = await withTenancies(await access.ownedProperties(req.user._id));
  res.json({
    flats: units.map((u) => u.label),
    tenants: units
      .filter((u) => u.tenancy?.tenant)
      .map((u) => ({ id: u.tenancy.tenant._id, name: u.tenancy.tenant.name, flat: u.label })),
  });
};

const getTenantPaymentDetails = (req, res) =>
  req.params.flatNumber ? tenancies.detailsByFlat(req, res) : tenancies.detailsByName(req, res);

module.exports = { getOwnerDashboard, getTenantsAndFlats, getTenantPaymentDetails };
