const Tenancy = require("../models/Tenancy");
const Property = require("../models/Property");
const User = require("../models/User");
const Setting = require("../models/Setting");
const audit = require("../services/audit");
const { notify } = require("../services/notify");
const access = require("../services/access");
const { rentSchedule, unpaidMonths } = require("../services/rent");
const { dueDateFor, periodOf, addMonths } = require("../utils/dates");
const { badRequest, conflict, notFound, forbidden, escapeRegex } = require("../utils/http");

const populate = [
  { path: "property", select: "block flatNumber floor" },
  { path: "tenant", select: "name email phone" },
  { path: "owner", select: "name email phone" },
];

const scope = (user) => {
  if (user.role === "admin") return {};
  if (user.role === "owner") return { owner: user._id };
  if (user.role === "tenant") return { tenant: user._id };
  throw forbidden();
};

const findManaged = async (user, id) => {
  const tenancy = await Tenancy.findOne({ _id: id, ...scope(user) });
  if (!tenancy) throw notFound("Tenancy");
  return tenancy;
};

/** Tenants an owner may attach: those who gave that flat at sign-up, or rented from them before. */
const candidateTenants = async (user) => {
  const occupied = await Tenancy.find({ status: "active" }).distinct("tenant");
  const filter = { role: "tenant", isActive: { $ne: false }, _id: { $nin: occupied } };
  if (user.role === "owner") {
    const labels = (await access.ownedProperties(user._id)).flatMap((p) => [p.flatNumber, access.flatLabel(p)]);
    const past = await Tenancy.find({ owner: user._id }).distinct("tenant");
    filter.$or = [
      { _id: { $in: past } },
      // A flat number typed at sign-up proves nothing until the email is verified.
      ...labels.map((l) => ({ isVerified: true, flatNumber: new RegExp(`^\\s*${escapeRegex(l)}\\s*$`, "i") })),
    ];
  }
  return User.find(filter).select("name email phone flatNumber isVerified").sort({ name: 1 });
};

const createTenancy = async (req, { propertyId, tenantId, rent, dueDay, dueDate, startDate }) => {
  const property = await Property.findById(propertyId);
  if (!property || (req.user.role === "owner" && !access.same(property.owner, req.user._id))) throw notFound("Flat");
  if (!property.isActive) throw badRequest("This flat is inactive");
  if (!property.owner) throw badRequest("Assign an owner to this flat first");

  const allowed = (await candidateTenants(req.user)).find((t) => access.same(t._id, tenantId));
  if (!allowed) {
    if (await Tenancy.exists({ tenant: tenantId, status: "active" })) throw conflict("That tenant already has an active tenancy");
    throw badRequest("That tenant cannot be assigned to this flat. Ask the administrator.");
  }
  if (await Tenancy.exists({ property: property._id, status: "active" })) {
    throw conflict("Tenant already exists for this flat");
  }

  const settings = await Setting.current();
  const tenancy = await Tenancy.create({
    property: property._id,
    tenant: tenantId,
    owner: property.owner,
    rent,
    dueDay: dueDay || (dueDate ? new Date(dueDate).getUTCDate() : settings.defaultRentDueDay),
    startDate: startDate || new Date(),
  });
  property.ownerOccupied = false;
  await property.save();
  await access.syncUserFlats(tenantId);
  await notify(tenantId, {
    type: "account",
    title: "Tenancy set up",
    message: `You are now registered as the tenant of flat ${access.flatLabel(property)}.`,
    relatedEntityId: tenancy._id,
    relatedEntityType: "Tenancy",
  });
  await audit(req, "tenancy.created", { entity: tenancy, summary: `${allowed.name} moved into ${access.flatLabel(property)}` });
  return tenancy;
};

const changeTerms = async (req, tenancy, { rent, dueDay, dueDate }) => {
  if (tenancy.status !== "active") throw conflict("This tenancy has ended");
  if (rent !== undefined) tenancy.rent = rent;
  if (dueDay || dueDate) tenancy.dueDay = dueDay || new Date(dueDate).getUTCDate();
  await tenancy.save();
  await notify(tenancy.tenant, {
    type: "account",
    title: "Tenancy terms updated",
    message: `Monthly rent is ₹${tenancy.rent}, due on day ${tenancy.dueDay}.`,
    relatedEntityId: tenancy._id,
    relatedEntityType: "Tenancy",
  });
  await audit(req, "tenancy.updated", { entity: tenancy });
  return tenancy;
};

const endTenancy = async (req, tenancy) => {
  if (tenancy.status !== "active") throw conflict("This tenancy has already ended");
  tenancy.status = "ended";
  tenancy.endDate = new Date();
  await tenancy.save();
  await access.syncUserFlats(tenancy.tenant);
  await notify(tenancy.tenant, { type: "account", title: "Tenancy ended", message: "Your tenancy has been closed.", relatedEntityId: tenancy._id, relatedEntityType: "Tenancy" });
  await audit(req, "tenancy.ended", { entity: tenancy });
  return tenancy;
};

const list = async (req, res) => {
  const filter = scope(req.user);
  if (req.valid.query.status) filter.status = req.valid.query.status;
  const items = await Tenancy.find(filter).sort({ status: 1, startDate: -1 }).populate(populate);
  res.json({ items });
};

const candidates = async (req, res) => res.json({ items: await candidateTenants(req.user) });

const create = async (req, res) => {
  const tenancy = await createTenancy(req, req.body);
  res.status(201).json({ message: "Tenant assigned", tenancy: await tenancy.populate(populate) });
};

const update = async (req, res) => {
  const tenancy = await changeTerms(req, await findManaged(req.user, req.params.id), req.body);
  res.json({ message: "Tenancy updated", tenancy: await tenancy.populate(populate) });
};

const end = async (req, res) => {
  await endTenancy(req, await findManaged(req.user, req.params.id));
  res.json({ message: "Tenancy ended" });
};

// ---- Original /api/tenants contract (owner's view), now backed by Tenancy ----

const legacyShape = async (tenancy) => {
  const next = unpaidMonths(await rentSchedule(tenancy))[0];
  return {
    _id: tenancy._id,
    name: tenancy.tenant?.name,
    tenantId: tenancy.tenant?._id,
    propertyId: tenancy.property?._id,
    flat: tenancy.property ? access.flatLabel(tenancy.property) : "",
    rent: tenancy.rent,
    dueDay: tenancy.dueDay,
    dueDate: next ? next.dueDate : dueDateFor(addMonths(periodOf(), 1), tenancy.dueDay),
    pendingAmount: unpaidMonths(await rentSchedule(tenancy)).reduce((sum, m) => sum + m.amount, 0),
  };
};

const ownActive = async (user) => Tenancy.find({ owner: user._id, status: "active" }).populate(populate);

const findByFlat = async (user, flat) => {
  const wanted = flat.trim().toUpperCase();
  const match = (await ownActive(user)).find((t) => access.flatLabel(t.property).toUpperCase() === wanted);
  if (!match) throw notFound("Tenant");
  return match;
};

const legacyList = async (req, res) => res.json(await Promise.all((await ownActive(req.user)).map(legacyShape)));

const legacyCreate = async (req, res) => {
  const { name, tenantId, flat, rent, dueDate } = req.body;
  const property = (await access.ownedProperties(req.user._id)).find(
    (p) => access.flatLabel(p).toUpperCase() === flat.toUpperCase()
  );
  if (!property) throw notFound("Flat");
  let id = tenantId;
  if (!id) {
    const matches = (await candidateTenants(req.user)).filter((t) => t.name === name);
    if (matches.length !== 1) throw badRequest("Select the tenant from the list");
    id = matches[0]._id;
  }
  const tenancy = await createTenancy(req, { propertyId: property._id, tenantId: id, rent, dueDate });
  res.status(201).json(await legacyShape(await tenancy.populate(populate)));
};

const legacyUpdate = async (req, res) => {
  const tenancy = await findByFlat(req.user, req.params.flat);
  await changeTerms(req, tenancy, req.body);
  res.json(await legacyShape(tenancy));
};

const legacyDelete = async (req, res) => {
  await endTenancy(req, await findByFlat(req.user, req.params.flat));
  res.json({ message: "Tenant removed successfully" });
};

const detailsByName = async (req, res) => {
  const name = req.params.tenantName;
  let tenancy;
  if (req.user.role === "tenant") {
    if (name !== req.user.name) throw forbidden();
    tenancy = await Tenancy.findOne({ tenant: req.user._id, status: "active" }).populate(populate);
  } else if (req.user.role === "owner") {
    tenancy = (await ownActive(req.user)).find((t) => t.tenant?.name === name);
  } else throw forbidden();
  if (!tenancy) throw notFound("Payment details");
  res.json(await legacyShape(tenancy));
};

const detailsByFlat = async (req, res) => res.json(await legacyShape(await findByFlat(req.user, req.params.flatNumber)));

module.exports = {
  list, candidates, create, update, end, candidateTenants,
  legacyList, legacyCreate, legacyUpdate, legacyDelete, detailsByName, detailsByFlat,
};
