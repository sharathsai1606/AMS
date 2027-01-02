const MaintenanceRequest = require("../models/MaintenanceRequest");
const Counter = require("../models/Counter");
const Property = require("../models/Property");
const Setting = require("../models/Setting");
const User = require("../models/User");
const audit = require("../services/audit");
const { notify, notifyAdmins } = require("../services/notify");
const access = require("../services/access");
const { storeUpload } = require("../services/files");
const { badRequest, conflict, notFound, forbidden, searchRegex, paginate } = require("../utils/http");

const HOUR = 3600000;
const DONE = ["Resolved", "Closed"];
const REOPEN_DAYS = 7;

const populate = [
  { path: "raisedBy", select: "name phone flatNumber" },
  { path: "assignee", select: "name role phone specialization" },
  { path: "timeline.by", select: "name role" },
  { path: "attachments completionImages", select: "originalName mimeType size" },
];

const link = (r) => ({ relatedEntityId: r._id, relatedEntityType: "MaintenanceRequest" });
const ownerOf = async (r) => (await Property.findById(r.property))?.owner;
const log = (request, req, type, text) => request.timeline.push({ by: req.user._id, type, text });

const isAssignee = (user, r) => access.same(r.assignee, user._id);
const isRaiser = (user, r) => access.same(r.raisedBy, user._id);

/** What this user may do next. The UI renders buttons from the same list. */
const allowedActions = (user, r) => {
  const admin = user.role === "admin";
  const staff = isAssignee(user, r);
  const open = !DONE.includes(r.status);
  const actions = ["comment"];
  if (admin && open) actions.push("assign", "schedule", "escalate");
  if (admin && r.status === "Submitted") actions.push("review");
  if (staff && r.status === "Assigned" && !r.acceptedAt) actions.push("accept");
  if ((admin || staff) && r.status === "Assigned") actions.push("start");
  if ((admin || staff) && r.status === "In Progress") actions.push("resolve");
  if ((admin || staff) && r.status !== "Closed") actions.push("note", "upload");
  if (r.status === "Resolved" && (isRaiser(user, r) || admin)) actions.push("close", "reopen");
  if (r.status === "Closed" && (isRaiser(user, r) || admin) && Date.now() - r.closedAt < REOPEN_DAYS * 24 * HOUR) {
    actions.push("reopen");
  }
  return actions;
};

const shape = (user, r) => ({
  ...r.toObject(),
  overdue: !DONE.includes(r.status) && r.expectedResolutionAt < new Date(),
  metSla: r.resolvedAt ? r.resolvedAt <= r.expectedResolutionAt : null,
  actions: allowedActions(user, r),
});

const findVisible = async (user, id) => {
  const request = await MaintenanceRequest.findOne({ $and: [{ _id: id }, await access.requestScope(user)] });
  if (!request) throw notFound("Maintenance request");
  return request;
};

const findFor = async (req, action) => {
  const request = await findVisible(req.user, req.params.id);
  if (!allowedActions(req.user, request).includes(action)) {
    throw forbidden("That action is not available for this request right now");
  }
  return request;
};

const respond = async (req, res, request, message, status = 200) =>
  res.status(status).json({ message, request: shape(req.user, await request.populate(populate)) });

const saveFiles = async (req, request, files, category) => {
  const ids = [];
  for (const file of files) {
    const doc = await storeUpload(file, { uploadedBy: req.user._id, category, relatedType: "MaintenanceRequest", relatedId: request._id });
    ids.push(doc._id);
  }
  return ids;
};

const announce = async (request, req, title, message, type = "request_status") =>
  notify([request.raisedBy._id || request.raisedBy, request.assignee], { type, title, message, ...link(request) }, { except: req.user._id });

const list = async (req, res) => {
  const { status, category, priority, search, overdue, open, assignee } = req.valid.query;
  const clauses = [await access.requestScope(req.user)];
  if (status) clauses.push({ status });
  if (category) clauses.push({ category });
  if (priority) clauses.push({ priority });
  if (assignee) clauses.push({ assignee });
  if (open) clauses.push({ status: open === "yes" ? { $nin: DONE } : { $in: DONE } });
  if (overdue === "yes") clauses.push({ status: { $nin: DONE }, expectedResolutionAt: { $lt: new Date() } });
  if (search) clauses.push({ $or: ["title", "requestNo", "flatNumber"].map((f) => ({ [f]: searchRegex(search) })) });
  const result = await paginate(MaintenanceRequest, { $and: clauses }, req.valid.query, { populate });
  res.json({ ...result, items: result.items.map((r) => shape(req.user, r)) });
};

const get = async (req, res) => {
  const request = await findVisible(req.user, req.params.id);
  res.json({ request: shape(req.user, await request.populate(populate)) });
};

const create = async (req, res) => {
  const { propertyId, ...data } = req.body;
  const property = await access.requireResidence(req.user, propertyId);
  const settings = await Setting.current();
  const slaHours = settings.slaHours[data.priority];
  const request = new MaintenanceRequest({
    ...data,
    requestNo: await Counter.next("MR"),
    raisedBy: req.user._id,
    property: property._id,
    flatNumber: access.flatLabel(property),
    slaHours,
    expectedResolutionAt: new Date(Date.now() + slaHours * HOUR),
  });
  log(request, req, "status", "Request submitted");
  request.attachments = await saveFiles(req, request, req.files?.images || [], "maintenance_image");
  await request.save();
  const message = `${request.requestNo} (${request.category}) from flat ${request.flatNumber}: ${request.title}`;
  await notifyAdmins({ type: "request_new", title: "New maintenance request", message, ...link(request) });
  await notify(property.owner, { type: "request_new", title: "New maintenance request", message, ...link(request) }, { except: req.user._id });
  await audit(req, "request.created", { entity: request, summary: message });
  await respond(req, res, request, "Maintenance request submitted", 201);
};

const schedule = async (req, res) => {
  const request = await findFor(req, "schedule");
  const { priority, expectedResolutionAt } = req.body;
  if (priority && priority !== request.priority) {
    log(request, req, "update", `Priority changed from ${request.priority} to ${priority}`);
    request.priority = priority;
    const settings = await Setting.current();
    request.slaHours = settings.slaHours[priority];
    request.expectedResolutionAt = new Date(request.createdAt.getTime() + request.slaHours * HOUR);
  }
  if (expectedResolutionAt) {
    request.expectedResolutionAt = expectedResolutionAt;
    log(request, req, "update", `Expected resolution set to ${expectedResolutionAt.toISOString().slice(0, 10)}`);
  }
  await request.save();
  await respond(req, res, request, "Request updated");
};

const review = async (req, res) => {
  const request = await findFor(req, "review");
  request.status = "Under Review";
  log(request, req, "status", "Under review");
  await request.save();
  await announce(request, req, "Request under review", `${request.requestNo} is being reviewed.`);
  await respond(req, res, request, "Marked as under review");
};

const assign = async (req, res) => {
  const request = await findFor(req, "assign");
  const assignee = await User.findById(req.body.assigneeId);
  if (!assignee || assignee.isActive === false || !access.assignableRoles().includes(assignee.role)) {
    throw badRequest("Assign an active member");
  }
  if (assignee.role === "owner" && !access.same(await ownerOf(request), assignee._id)) {
    throw badRequest("Only the owner of this flat can be assigned");
  }
  request.assignee = assignee._id;
  request.acceptedAt = null;
  request.status = "Assigned";
  log(request, req, "status", `Assigned to ${assignee.name}`);
  await request.save();
  await notify(assignee._id, { type: "request_assigned", title: "New work assigned to you", message: `${request.requestNo}: ${request.title} (flat ${request.flatNumber})`, ...link(request) });
  await notify(request.raisedBy, { type: "request_assigned", title: "Your request was assigned", message: `${assignee.name} will handle ${request.requestNo}.`, ...link(request) });
  await audit(req, "request.assigned", { entity: request, summary: `${request.requestNo} → ${assignee.name}` });
  await respond(req, res, request, "Request assigned");
};

const accept = async (req, res) => {
  const request = await findFor(req, "accept");
  request.acceptedAt = new Date();
  log(request, req, "update", "Assignment accepted");
  await request.save();
  await announce(request, req, "Assignment accepted", `${req.user.name} accepted ${request.requestNo}.`);
  await respond(req, res, request, "Assignment accepted");
};

const start = async (req, res) => {
  const request = await findFor(req, "start");
  request.acceptedAt ||= new Date();
  request.status = "In Progress";
  log(request, req, "status", "Work started");
  await request.save();
  await announce(request, req, "Work started", `${request.requestNo} is in progress.`);
  await respond(req, res, request, "Marked as in progress");
};

const resolve = async (req, res) => {
  const request = await findFor(req, "resolve");
  request.status = "Resolved";
  request.resolvedAt = new Date();
  request.resolutionNotes = req.body.notes;
  log(request, req, "status", `Resolved: ${req.body.notes}`);
  await request.save();
  await announce(request, req, "Work completed — please confirm", `${request.requestNo} was marked resolved. Confirm it in the request page.`);
  await notifyAdmins({ type: "request_status", title: "Request resolved", message: `${request.requestNo}: ${request.title}`, ...link(request) }, { except: req.user._id });
  await audit(req, "request.resolved", { entity: request, summary: request.requestNo });
  await respond(req, res, request, "Marked as resolved");
};

const close = async (req, res) => {
  const request = await findFor(req, "close");
  request.status = "Closed";
  request.closedAt = new Date();
  log(request, req, "status", isRaiser(req.user, request) ? "Resident confirmed the fix. Closed." : "Closed by administrator");
  await request.save();
  await announce(request, req, "Request closed", `${request.requestNo} is closed.`);
  await respond(req, res, request, "Request closed");
};

const reopen = async (req, res) => {
  const request = await findFor(req, "reopen");
  request.status = request.assignee ? "Assigned" : "Under Review";
  request.acceptedAt = null;
  request.resolvedAt = null;
  request.closedAt = null;
  request.reopenCount += 1;
  request.expectedResolutionAt = new Date(Date.now() + request.slaHours * HOUR);
  log(request, req, "status", `Reopened: ${req.body.reason}`);
  await request.save();
  await announce(request, req, "Request reopened", `${request.requestNo}: ${req.body.reason}`);
  await notifyAdmins({ type: "request_status", title: "Request reopened", message: `${request.requestNo}: ${req.body.reason}`, ...link(request) }, { except: req.user._id });
  await respond(req, res, request, "Request reopened");
};

const escalate = async (req, res) => {
  const request = await findFor(req, "escalate");
  request.escalatedAt = new Date();
  request.priority = "Urgent";
  log(request, req, "update", `Escalated: ${req.body.reason}`);
  await request.save();
  await notify(request.assignee, { type: "request_status", title: "Request escalated", message: `${request.requestNo}: ${req.body.reason}`, ...link(request) });
  await audit(req, "request.escalated", { entity: request, summary: request.requestNo });
  await respond(req, res, request, "Request escalated");
};

const addEntry = (action, type) => async (req, res) => {
  const request = await findFor(req, action);
  log(request, req, type, req.body.text);
  await request.save();
  await announce(request, req, type === "note" ? "Work note added" : "New comment", `${request.requestNo}: ${req.body.text.slice(0, 120)}`, "comment");
  await respond(req, res, request, type === "note" ? "Note added" : "Comment added");
};

const upload = async (req, res) => {
  const request = await findFor(req, "upload");
  const files = req.files?.images || [];
  if (!files.length) throw badRequest("Choose at least one image");
  if (request.completionImages.length + files.length > 10) throw conflict("A request can hold at most 10 completion images");
  request.completionImages.push(...(await saveFiles(req, request, files, "completion_image")));
  log(request, req, "update", `${files.length} completion image(s) added`);
  await request.save();
  await respond(req, res, request, "Images uploaded");
};

module.exports = {
  list, get, create, schedule, review, assign, accept, start, resolve, close, reopen, escalate,
  comment: addEntry("comment", "comment"), note: addEntry("note", "note"), upload, findVisible,
};
