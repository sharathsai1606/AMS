// Single place that decides which records a signed-in user may see.
// Nothing here trusts ids or flat numbers sent by the client.
const env = require("../config/env");
const Property = require("../models/Property");
const Tenancy = require("../models/Tenancy");
const User = require("../models/User");
const { forbidden, badRequest } = require("../utils/http");

const same = (a, b) => Boolean(a && b) && String(a._id || a) === String(b._id || b);

const flatLabel = (p) => (p.block ? `${p.block}-${p.flatNumber}` : p.flatNumber);

const ownedProperties = (userId) => Property.find({ owner: userId }).sort({ block: 1, flatNumber: 1 });

const activeTenancy = (userId) =>
  Tenancy.findOne({ tenant: userId, status: "active" }).populate("property").populate("owner", "name email phone");

/** Who a repair or complaint can be handed to. */
const assignableRoles = () => (env.features.staff ? ["staff", "owner", "admin"] : ["owner", "admin"]);

/** Flats the user lives in or owns. A committee member may own one too. */
const residencesOf = async (user) => {
  if (user.role === "owner" || user.role === "admin") return ownedProperties(user._id).where({ isActive: true });
  if (user.role === "tenant") {
    const tenancy = await activeTenancy(user._id);
    return tenancy?.property ? [tenancy.property] : [];
  }
  return [];
};

/** Apartment members: the committee, and anyone with a flat. Only they see the money. */
const isMember = async (user) => user.role === "admin" || (await residencesOf(user)).length > 0;

/** The flat a new request is filed against. */
const requireResidence = async (user, propertyId) => {
  const list = await residencesOf(user);
  if (!list.length) throw forbidden("No flat is assigned to your account yet. Please contact the administrator.");
  if (!propertyId) return list[0];
  const match = list.find((p) => same(p, propertyId));
  if (!match) throw badRequest("That flat is not linked to your account");
  return match;
};

// Records from before properties existed only carry a flat number.
const ownedFlatClauses = async (userId) => {
  const props = await ownedProperties(userId);
  return [
    { property: { $in: props.map((p) => p._id) } },
    { property: null, flatNumber: { $in: props.flatMap((p) => [p.flatNumber, flatLabel(p)]) } },
  ];
};

const complaintScope = async (user) => {
  if (user.role === "admin") return {};
  if (user.role === "staff") return { assignee: user._id };
  if (user.role === "tenant") return { raisedBy: user._id };
  return { $or: [{ raisedBy: user._id }, { assignee: user._id }, ...(await ownedFlatClauses(user._id))] };
};

const requestScope = async (user) => {
  if (user.role === "admin") return {};
  if (user.role === "staff") return { assignee: user._id };
  if (user.role === "tenant") return { raisedBy: user._id };
  const props = await ownedProperties(user._id);
  return { $or: [{ raisedBy: user._id }, { assignee: user._id }, { property: { $in: props.map((p) => p._id) } }] };
};

const ownsFlatOf = async (user, record) => {
  if (user.role !== "owner") return false;
  const filter = record.property
    ? { _id: record.property._id || record.property, owner: user._id }
    : { flatNumber: record.flatNumber, owner: user._id };
  return Boolean(await Property.exists(filter));
};

/** Keeps the display label on a user in step with their flats. */
const syncUserFlats = async (...userIds) => {
  for (const id of userIds.filter(Boolean)) {
    const user = await User.findById(id._id || id);
    if (!user || !["owner", "tenant", "admin"].includes(user.role)) continue;
    const flats = await residencesOf(user);
    user.flatNumber = flats.map(flatLabel).join(", ");
    await user.save();
  }
};

module.exports = {
  same, flatLabel, ownedProperties, activeTenancy, residencesOf, isMember, assignableRoles, requireResidence,
  complaintScope, requestScope, ownsFlatOf, syncUserFlats,
};
