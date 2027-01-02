const Dispute = require("../models/Dispute");
const User = require("../models/User");
const audit = require("../services/audit");
const { notify, notifyAdmins } = require("../services/notify");
const access = require("../services/access");
const { badRequest, notFound, searchRegex, paginate } = require("../utils/http");

const populate = [
  { path: "raisedBy", select: "name flatNumber role" },
  { path: "against", select: "name flatNumber role" },
  { path: "complaint", select: "title flatNumber" },
  { path: "comments.author", select: "name role" },
];

const link = (d) => ({ relatedEntityId: d._id, relatedEntityType: "Dispute" });

/**
 * If a referenced account no longer exists, populate() yields null. Fall back to
 * the name saved at filing time and say so, instead of showing a blank.
 */
const serialize = (dispute) => {
  const out = dispute.toObject();
  for (const key of ["raisedBy", "against"]) {
    if (out[key]) continue;
    const saved = out[`${key}Snapshot`];
    out[key] = { name: saved?.name || "Unknown (account record missing)", flatNumber: saved?.flatNumber || "", removed: true };
  }
  delete out.raisedBySnapshot;
  delete out.againstSnapshot;
  return out;
};

const parties = (d) => [d.raisedBy?._id || d.raisedBy, d.against?._id || d.against];

const findForParty = async (user, id) => {
  const filter = { _id: id };
  if (user.role !== "admin") filter.$or = [{ raisedBy: user._id }, { against: user._id }];
  const dispute = await Dispute.findOne(filter);
  if (!dispute) throw notFound("Dispute");
  return dispute;
};

const create = async (req, res) => {
  const { description, against, propertyId } = req.body;
  const property = await access.requireResidence(req.user, propertyId);
  if (access.same(against, req.user._id)) throw badRequest("You cannot raise a dispute against yourself");
  const other = await User.findById(against);
  if (!other || !["owner", "tenant"].includes(other.role) || other.isActive === false || !other.isVerified) {
    throw badRequest("Choose an active resident to raise the dispute against");
  }
  const dispute = await Dispute.create({
    description,
    against: other._id,
    raisedBy: req.user._id,
    flatNumber: access.flatLabel(property),
    raisedBySnapshot: { name: req.user.name, flatNumber: req.user.flatNumber },
    againstSnapshot: { name: other.name, flatNumber: other.flatNumber },
  });
  await notifyAdmins({ type: "dispute_new", title: "New dispute", message: `${req.user.name} raised a dispute against ${other.name}.`, ...link(dispute) });
  await notify(other._id, { type: "dispute_new", title: "A dispute names you", message: `${req.user.name} (flat ${dispute.flatNumber}) raised a dispute.`, ...link(dispute) });
  await audit(req, "dispute.created", { entity: dispute, summary: `${req.user.name} vs ${other.name}` });
  res.status(201).json({ message: "Dispute raised successfully", dispute: serialize(await dispute.populate(populate)) });
};

const getAll = async (req, res) => {
  const { status, search } = req.valid.query;
  const filter = {};
  if (status) filter.status = status;
  if (search) filter.$or = ["description", "flatNumber"].map((f) => ({ [f]: searchRegex(search) }));
  const result = await paginate(Dispute, filter, req.valid.query, { populate });
  res.json({ disputes: result.items.map(serialize), total: result.total, page: result.page, pages: result.pages });
};

const getMine = async (req, res) => {
  const find = async (filter) => (await Dispute.find(filter).sort({ createdAt: -1 }).populate(populate)).map(serialize);
  const [disputes, againstMe] = await Promise.all([find({ raisedBy: req.user._id }), find({ against: req.user._id })]);
  res.json({ disputes, againstMe });
};

const updateStatus = async (req, res) => {
  const dispute = await Dispute.findById(req.params.id);
  if (!dispute) throw notFound("Dispute");
  dispute.status = req.body.status;
  await dispute.save();
  await notify(parties(dispute), { type: "dispute_status", title: "Dispute status changed", message: `Your dispute for flat ${dispute.flatNumber} is now ${dispute.status}.`, ...link(dispute) });
  await audit(req, "dispute.status", { entity: dispute, summary: dispute.status });
  res.json({ message: "Status updated", dispute: serialize(await dispute.populate(populate)) });
};

const addComment = async (req, res) => {
  const dispute = await findForParty(req.user, req.params.id);
  dispute.comments.push({ text: req.body.text, author: req.user._id, role: req.user.role });
  await dispute.save();
  const data = { type: "comment", title: "New comment on a dispute", message: req.body.text.slice(0, 120), ...link(dispute) };
  await notify(parties(dispute), data, { except: req.user._id });
  if (req.user.role !== "admin") await notifyAdmins(data);
  res.json({ message: "Comment added", dispute: serialize(await dispute.populate(populate)) });
};

module.exports = { create, getAll, getMine, updateStatus, addComment };
