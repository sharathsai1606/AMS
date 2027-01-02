const Property = require("../models/Property");
const Tenancy = require("../models/Tenancy");
const User = require("../models/User");
const audit = require("../services/audit");
const { notify } = require("../services/notify");
const access = require("../services/access");
const { badRequest, conflict, notFound, forbidden, searchRegex, paginate } = require("../utils/http");

const OWNER_FIELDS = ["monthlyRent", "details", "ownerOccupied"];

const withTenancies = async (properties) => {
  const tenancies = await Tenancy.find({ property: { $in: properties.map((p) => p._id) }, status: "active" })
    .populate("tenant", "name email phone");
  const byProperty = new Map(tenancies.map((t) => [String(t.property), t]));
  return properties.map((p) => {
    const tenancy = byProperty.get(String(p._id));
    return {
      ...p.toObject(),
      label: access.flatLabel(p),
      tenancy: tenancy
        ? { _id: tenancy._id, tenant: tenancy.tenant, rent: tenancy.rent, dueDay: tenancy.dueDay, startDate: tenancy.startDate }
        : null,
      occupancy: tenancy || p.ownerOccupied ? "Occupied" : "Vacant",
    };
  });
};

/** The properties a user is allowed to see. */
const scope = async (user) => {
  if (user.role === "admin") return {};
  if (user.role === "owner") return { owner: user._id };
  if (user.role === "tenant") {
    const tenancy = await access.activeTenancy(user._id);
    return { _id: tenancy?.property?._id || null };
  }
  throw forbidden();
};

const list = async (req, res) => {
  const { search, block, owner, active, occupancy } = req.valid.query;
  const clauses = [await scope(req.user)];
  if (block) clauses.push({ block: block.toUpperCase() });
  if (owner && req.user.role === "admin") clauses.push({ owner });
  if (active) clauses.push({ isActive: active === "yes" });
  if (search) clauses.push({ $or: [{ flatNumber: searchRegex(search) }, { block: searchRegex(search) }] });
  if (occupancy) {
    const rented = await Tenancy.find({ status: "active" }).distinct("property");
    clauses.push(
      occupancy === "occupied"
        ? { $or: [{ _id: { $in: rented } }, { ownerOccupied: true }] }
        : { _id: { $nin: rented }, ownerOccupied: false }
    );
  }
  const result = await paginate(Property, { $and: clauses }, req.valid.query, {
    sort: { block: 1, flatNumber: 1 },
    populate: [{ path: "owner", select: "name email phone" }],
  });
  res.json({ ...result, items: await withTenancies(result.items) });
};

const get = async (req, res) => {
  const property = await Property.findOne({ $and: [{ _id: req.params.id }, await scope(req.user)] })
    .populate("owner", "name email phone");
  if (!property) throw notFound("Flat");
  res.json({ property: (await withTenancies([property]))[0] });
};

const assertOwner = async (ownerId) => {
  const owner = await User.findById(ownerId);
  if (!owner || !["owner", "admin"].includes(owner.role) || owner.isActive === false) {
    throw badRequest("Choose an active owner account");
  }
  return owner;
};

const announceAssignment = (property, ownerId) =>
  notify(ownerId, {
    type: "account",
    title: "Flat assigned to you",
    message: `Flat ${access.flatLabel(property)} is now linked to your account.`,
    relatedEntityId: property._id,
    relatedEntityType: "Property",
  });

const create = async (req, res) => {
  if (req.body.owner) await assertOwner(req.body.owner);
  if (await Property.exists({ block: (req.body.block || "").toUpperCase(), flatNumber: req.body.flatNumber.toUpperCase() })) {
    throw conflict("That flat already exists in this block");
  }
  const property = await Property.create(req.body);
  if (property.owner) {
    await access.syncUserFlats(property.owner);
    await announceAssignment(property, property.owner);
  }
  await audit(req, "property.created", { entity: property, summary: `Added flat ${access.flatLabel(property)}` });
  res.status(201).json({ message: "Flat added", property });
};

const update = async (req, res) => {
  const property = await Property.findById(req.params.id);
  if (!property) throw notFound("Flat");
  const changes = { ...req.body };

  if (req.user.role === "owner") {
    if (!access.same(property.owner, req.user._id)) throw notFound("Flat");
    const blocked = Object.keys(changes).filter((k) => !OWNER_FIELDS.includes(k));
    if (blocked.length) throw forbidden(`Only the administrator can change: ${blocked.join(", ")}`);
  }

  const tenancy = await Tenancy.findOne({ property: property._id, status: "active" });
  const previousOwner = property.owner;
  if (changes.owner) await assertOwner(changes.owner);
  if (tenancy && changes.owner === null) throw conflict("End the tenancy before removing the owner");
  if (tenancy && changes.isActive === false) throw conflict("End the tenancy before deactivating this flat");
  if (tenancy && changes.ownerOccupied) throw conflict("This flat has an active tenant");

  property.set(changes);
  await property.save();

  const ownerChanged = !access.same(previousOwner, property.owner) && (previousOwner || property.owner);
  if (ownerChanged && tenancy) {
    tenancy.owner = property.owner;
    await tenancy.save();
  }
  await access.syncUserFlats(previousOwner, property.owner, tenancy?.tenant);
  if (ownerChanged && property.owner) await announceAssignment(property, property.owner);
  await audit(req, "property.updated", { entity: property, summary: `Updated flat ${access.flatLabel(property)}` });
  res.json({ message: "Flat updated", property });
};

module.exports = { list, get, create, update, withTenancies };
