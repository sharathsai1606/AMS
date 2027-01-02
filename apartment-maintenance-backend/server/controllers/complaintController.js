const Complaint = require("../models/Complaint");
const Counter = require("../models/Counter");
const User = require("../models/User");
const Property = require("../models/Property");
const audit = require("../services/audit");
const { notify, notifyAdmins } = require("../services/notify");
const access = require("../services/access");
const { storeUpload } = require("../services/files");
const { badRequest, conflict, notFound, forbidden, searchRegex, paginate } = require("../utils/http");

const populate = [
  { path: "raisedBy", select: "name email flatNumber" },
  { path: "assignee", select: "name role" },
  { path: "comments.author", select: "name role" },
  { path: "history.by", select: "name" },
  { path: "attachments", select: "originalName mimeType size" },
];

const LOCKED = ["Resolved", "Closed"];
const link = (c) => ({ relatedEntityId: c._id, relatedEntityType: "Complaint" });

/** 404 (not 403) for records outside the user's scope, so ids cannot be probed. */
const findVisible = async (user, id) => {
  const complaint = await Complaint.findOne({ $and: [{ _id: id }, await access.complaintScope(user)] });
  if (!complaint) throw notFound("Complaint");
  return complaint;
};

const ownerOf = async (complaint) => {
  const filter = complaint.property ? { _id: complaint.property } : { flatNumber: complaint.flatNumber };
  return (await Property.findOne(filter))?.owner;
};

const everyoneOn = async (c) => [c.raisedBy, c.assignee, await ownerOf(c)];

const record = (complaint, req, action) => complaint.history.push({ by: req.user._id, action });

const addComment = (complaint, req, text) =>
  complaint.comments.push({ text, author: req.user._id, role: req.user.role });

const setStatusValue = (complaint, status) => {
  complaint.status = status;
  complaint.resolvedAt = LOCKED.includes(status) ? complaint.resolvedAt || new Date() : null;
};

const respond = async (res, complaint, message, status = 200) =>
  res.status(status).json({ message, complaint: await complaint.populate(populate), comments: complaint.comments });

const raiseComplaint = async (req, res) => {
  const { propertyId, ...data } = req.body;
  const property = await access.requireResidence(req.user, propertyId);
  const complaint = new Complaint({
    ...data,
    complaintNo: await Counter.next("CMP"),
    status: "Pending",
    raisedBy: req.user._id,
    property: property._id,
    flatNumber: access.flatLabel(property),
    issueDate: data.issueDate || new Date(),
  });
  record(complaint, req, "Complaint submitted");
  for (const file of [...(req.files?.image || []), ...(req.files?.attachments || [])]) {
    const doc = await storeUpload(file, {
      uploadedBy: req.user._id,
      category: "complaint_attachment",
      relatedType: "Complaint",
      relatedId: complaint._id,
    });
    complaint.attachments.push(doc._id);
  }
  await complaint.save();

  const data2 = {
    type: "complaint_new",
    title: "New complaint",
    message: `${complaint.complaintNo} from flat ${complaint.flatNumber}: ${complaint.title}`,
    ...link(complaint),
  };
  await notify(property.owner, data2, { except: req.user._id });
  await notifyAdmins(data2);
  await audit(req, "complaint.created", { entity: complaint, summary: data2.message });
  await respond(res, complaint, "Complaint raised successfully", 201);
};

const filtersFrom = async (req) => {
  const { status, priority, flatNumber, search, open, forwarded } = req.valid.query;
  const clauses = [await access.complaintScope(req.user)];
  if (status) clauses.push({ status });
  if (open) clauses.push({ status: open === "yes" ? { $nin: LOCKED } : { $in: LOCKED } });
  if (forwarded === "yes") clauses.push({ forwardedToAdmin: true });
  if (priority) clauses.push({ priority });
  if (flatNumber) clauses.push({ flatNumber: searchRegex(flatNumber) });
  if (search) clauses.push({ $or: ["title", "description", "complaintNo"].map((f) => ({ [f]: searchRegex(search) })) });
  return { $and: clauses };
};

const getComplaints = async (req, res) => {
  const result = await paginate(Complaint, await filtersFrom(req), req.valid.query, { populate });
  res.json({ complaints: result.items, total: result.total, page: result.page, pages: result.pages });
};

const getComplaintsForOwner = async (req, res) => {
  const complaints = await Complaint.find(await access.complaintScope(req.user)).sort({ createdAt: -1 }).populate(populate);
  res.json({ complaints });
};

const getForwardedComplaintsForAdmin = async (req, res) => {
  const complaints = await Complaint.find({ forwardedToAdmin: true }).sort({ createdAt: -1 }).populate(populate);
  res.json({ complaints });
};

const getComplaint = async (req, res) => {
  const complaint = await findVisible(req.user, req.params.id);
  res.json({ complaint: await complaint.populate(populate) });
};

/** Edits one complaint by its id; only the tenant who raised it, and only while open. */
const updateComplaintById = async (req, res) => {
  const complaint = await findVisible(req.user, req.params.id);
  if (!access.same(complaint.raisedBy, req.user._id)) throw forbidden("Only the person who raised this complaint can edit it");
  if (LOCKED.includes(complaint.status)) throw badRequest("Cannot edit a resolved complaint");
  complaint.set(req.body);
  record(complaint, req, "Details edited");
  await complaint.save();
  await audit(req, "complaint.updated", { entity: complaint });
  await respond(res, complaint, "Complaint updated");
};

const ownerComplaint = async (req) => {
  const complaint = await findVisible(req.user, req.params.id);
  if (!(await access.ownsFlatOf(req.user, complaint))) throw forbidden("Only the flat's owner can do that");
  return complaint;
};

/** Owner replies to the tenant. */
const forwardToTenant = async (req, res) => {
  const complaint = await ownerComplaint(req);
  addComment(complaint, req, req.body.text);
  record(complaint, req, "Owner responded");
  await complaint.save();
  await notify(complaint.raisedBy, { type: "comment", title: "Owner responded", message: `${complaint.complaintNo || complaint.title}: ${req.body.text}`, ...link(complaint) });
  await respond(res, complaint, "Response sent to tenant");
};

const forwardToAdmin = async (req, res) => {
  const complaint = await ownerComplaint(req);
  if (LOCKED.includes(complaint.status)) throw conflict("This complaint is already resolved");
  if (complaint.forwardedToAdmin) throw conflict("Already forwarded to the administrator");
  addComment(complaint, req, req.body.forwardComment || "Forwarded to admin for escalation.");
  complaint.forwardedToAdmin = true;
  setStatusValue(complaint, "Escalated to Admin");
  record(complaint, req, "Forwarded to admin");
  await complaint.save();
  const data = { type: "complaint_status", title: "Complaint escalated", message: `${complaint.complaintNo || complaint.title} was escalated by the owner.`, ...link(complaint) };
  await notifyAdmins(data);
  await notify(complaint.raisedBy, data);
  await respond(res, complaint, "Complaint forwarded to admin");
};

const addCommentToComplaint = async (req, res) => {
  const complaint = await findVisible(req.user, req.params.id);
  if (complaint.status === "Closed") throw conflict("This complaint is closed");
  addComment(complaint, req, req.body.text);
  await complaint.save();
  await notify(
    await everyoneOn(complaint),
    { type: "comment", title: "New comment on a complaint", message: `${complaint.complaintNo || complaint.title}: ${req.body.text.slice(0, 120)}`, ...link(complaint) },
    { except: req.user._id }
  );
  await respond(res, complaint, "Comment added");
};

const updateStatus = async (req, res) => {
  const complaint = await findVisible(req.user, req.params.id);
  const { status, comment } = req.body;
  const isAssignee = access.same(complaint.assignee, req.user._id);
  if (req.user.role !== "admin" && !(isAssignee && status === "In Progress" && complaint.status === "Assigned")) {
    throw forbidden("Only the administrator can change this status");
  }
  const previous = complaint.status;
  setStatusValue(complaint, status);
  if (comment) addComment(complaint, req, comment);
  record(complaint, req, `Status: ${previous} → ${status}`);
  await complaint.save();
  await notify(
    await everyoneOn(complaint),
    { type: "complaint_status", title: "Complaint status changed", message: `${complaint.complaintNo || complaint.title} is now ${status}.`, ...link(complaint) },
    { except: req.user._id }
  );
  await audit(req, "complaint.status", { entity: complaint, summary: `${complaint.title}: ${status}` });
  await respond(res, complaint, "Complaint status updated successfully");
};

const assign = async (req, res) => {
  const complaint = await findVisible(req.user, req.params.id);
  if (complaint.status === "Closed") throw conflict("This complaint is closed");
  const assignee = await User.findById(req.body.assigneeId);
  if (!assignee || assignee.isActive === false || !access.assignableRoles().includes(assignee.role)) {
    throw badRequest("Assign an active member");
  }
  if (assignee.role === "owner" && !access.same(await ownerOf(complaint), assignee._id)) {
    throw badRequest("Only the owner of this flat can be assigned");
  }
  complaint.assignee = assignee._id;
  complaint.tenantResolution = null;
  setStatusValue(complaint, "Assigned");
  if (req.body.comment) addComment(complaint, req, req.body.comment);
  record(complaint, req, `Assigned to ${assignee.name}`);
  await complaint.save();
  await notify(assignee._id, { type: "complaint_assigned", title: "Complaint assigned to you", message: `${complaint.complaintNo || complaint.title} (flat ${complaint.flatNumber})`, ...link(complaint) });
  await notify(complaint.raisedBy, { type: "complaint_assigned", title: "Your complaint was assigned", message: `${assignee.name} is handling "${complaint.title}".`, ...link(complaint) });
  await audit(req, "complaint.assigned", { entity: complaint, summary: `${complaint.title} → ${assignee.name}` });
  await respond(res, complaint, "Complaint assigned");
};

/** The tenant confirms (yes/no) that an assigned complaint has actually been fixed. */
const tenantResolution = async (req, res) => {
  const complaint = await findVisible(req.user, req.params.id);
  if (!access.same(complaint.raisedBy, req.user._id)) throw forbidden();
  if (!["Assigned", "In Progress"].includes(complaint.status)) throw conflict("This complaint is not awaiting your confirmation");
  const answer = req.body.tenantResolution;
  complaint.tenantResolution = answer;
  setStatusValue(complaint, answer === "yes" ? "Resolved" : "In Progress");
  record(complaint, req, answer === "yes" ? "Tenant confirmed resolution" : "Tenant reported the issue is not resolved");
  await complaint.save();
  const data = {
    type: "complaint_status",
    title: answer === "yes" ? "Resolution confirmed" : "Issue still unresolved",
    message: `${complaint.complaintNo || complaint.title} (flat ${complaint.flatNumber})`,
    ...link(complaint),
  };
  await notifyAdmins(data);
  await notify(complaint.assignee, data);
  await respond(res, complaint, "Thanks, your answer was recorded");
};

module.exports = {
  raiseComplaint, getComplaints, getComplaintsForOwner, getForwardedComplaintsForAdmin, getComplaint,
  updateComplaintById, forwardToTenant, forwardToAdmin, addCommentToComplaint, updateStatus, assign, tenantResolution,
  findVisible,
};
