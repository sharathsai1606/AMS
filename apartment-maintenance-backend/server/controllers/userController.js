const crypto = require("crypto");
const env = require("../config/env");
const User = require("../models/User");
const Property = require("../models/Property");
const Tenancy = require("../models/Tenancy");
const audit = require("../services/audit");
const { notify } = require("../services/notify");
const { residencesOf, flatLabel } = require("../services/access");
const { hashPassword, issueReset, findByEmail } = require("./authController");
const { badRequest, conflict, notFound, forbidden, searchRegex, paginate } = require("../utils/http");

const getUserCount = async (req, res) => {
  const count = (role) => User.countDocuments(role ? { role } : {});
  const [totalUsers, totalTenants, totalOwners, totalStaff] = await Promise.all([
    count(), count("tenant"), count("owner"), count("staff"),
  ]);
  res.json({ totalUsers, totalTenants, totalOwners, totalStaff });
};

/** Admins get everyone; residents get only the names they may raise a dispute against. */
const getAllUsers = async (req, res) => {
  if (req.user.role === "admin") {
    const users = await User.find().sort({ name: 1 }).limit(1000);
    return res.json(users.map((u) => u.toSafeJSON()));
  }
  if (!["owner", "tenant"].includes(req.user.role) || !(await residencesOf(req.user)).length) {
    throw forbidden("The resident directory opens once a flat is assigned to you");
  }
  const users = await User.find({
    _id: { $ne: req.user._id },
    role: { $in: ["owner", "tenant"] },
    isActive: { $ne: false },
    isVerified: true,
    flatNumber: { $ne: "" },
  })
    .select("name flatNumber role")
    .sort({ name: 1 });
  res.json(users);
};

const listUsers = async (req, res) => {
  const { search, role, flat, status, verified } = req.valid.query;
  const filter = {};
  if (role) filter.role = role;
  if (flat) filter.flatNumber = searchRegex(flat);
  if (status) filter.isActive = status === "active" ? { $ne: false } : false;
  if (verified) filter.isVerified = verified === "yes";
  if (search) filter.$or = ["name", "email", "phone"].map((f) => ({ [f]: searchRegex(search) }));
  const result = await paginate(User, filter, req.valid.query);
  res.json({ ...result, items: result.items.map((u) => u.toSafeJSON()) });
};

const assertRoleInUse = (role) => {
  if (role === "staff" && !env.features.staff) throw badRequest("Maintenance staff accounts are switched off");
};

const createUser = async (req, res) => {
  const { name, email, phone, role, flatNumber, specialization } = req.body;
  assertRoleInUse(role);
  if (await findByEmail(email)) throw conflict("Email already exists");
  const user = new User({
    name, email, phone, role, flatNumber, specialization,
    password: await hashPassword(crypto.randomBytes(24).toString("hex")),
  });
  await user.save();
  let emailSent = true;
  try {
    await issueReset(user, { invite: true });
  } catch (err) {
    console.error("Invite email failed:", err.message);
    emailSent = false;
  }
  await audit(req, "user.created", { entity: user, summary: `Added ${name} (${role})` });
  res.status(201).json({
    message: emailSent
      ? "User added. An email with a set-password link has been sent."
      : "User added, but the invitation email failed. Ask them to use “Forgot password”.",
    user: user.toSafeJSON(),
  });
};

/** Blocks changes that would leave flats or tenancies pointing at the wrong kind of account. */
const assertCanLeaveRole = async (user, nextRole) => {
  if (["owner", "admin"].includes(user.role) && !["owner", "admin"].includes(nextRole) && (await Property.exists({ owner: user._id }))) {
    throw conflict("Reassign this owner's flats first");
  }
  if (user.role === "tenant" && (await Tenancy.exists({ tenant: user._id, status: "active" }))) {
    throw conflict("End this tenant's tenancy first");
  }
};

const applyActive = async (req, user, isActive) => {
  if (!isActive && String(user._id) === String(req.user._id)) throw badRequest("You cannot deactivate your own account");
  user.isActive = isActive;
  if (!isActive) user.tokenVersion = (user.tokenVersion || 0) + 1;
};

const updateUser = async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw notFound("User");
  const { isActive, ...changes } = req.body;

  if (changes.role && changes.role !== user.role) {
    if (String(user._id) === String(req.user._id)) throw badRequest("You cannot change your own role");
    assertRoleInUse(changes.role);
    await assertCanLeaveRole(user, changes.role);
    user.tokenVersion = (user.tokenVersion || 0) + 1;
  }
  if (changes.email && changes.email !== user.email.toLowerCase()) {
    const other = await findByEmail(changes.email);
    if (other && String(other._id) !== String(user._id)) throw conflict("Email already exists");
  }
  // Flat labels for assigned residents come from their flats, not free text.
  if (["owner", "tenant", "admin"].includes(user.role) && (await residencesOf(user)).length) delete changes.flatNumber;

  user.set(changes);
  if (isActive !== undefined) await applyActive(req, user, isActive);
  await user.save();
  await audit(req, "user.updated", { entity: user, summary: `Updated ${user.name}` });
  res.json(user.toSafeJSON());
};

const setStatus = async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw notFound("User");
  await applyActive(req, user, req.body.isActive);
  await user.save();
  const word = req.body.isActive ? "activated" : "deactivated";
  await audit(req, `user.${word}`, { entity: user, summary: `${user.name} ${word}` });
  if (req.body.isActive) await notify(user._id, { type: "account", title: "Account reactivated", message: "Your account is active again." });
  res.json({ message: `Account ${word}`, user: user.toSafeJSON() });
};

/** Kept for API compatibility. Accounts are deactivated so history stays intact. */
const deleteUser = async (req, res) => {
  req.body = { isActive: false };
  return setStatus(req, res);
};

module.exports = { getUserCount, getAllUsers, listUsers, createUser, updateUser, setStatus, deleteUser, flatLabel };
