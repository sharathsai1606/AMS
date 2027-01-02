const fs = require("fs");
const Doc = require("../models/Document");
const Tenancy = require("../models/Tenancy");
const audit = require("../services/audit");
const { notify } = require("../services/notify");
const access = require("../services/access");
const { storeUpload, pathFor } = require("../services/files");
const complaints = require("./complaintController");
const requests = require("./maintenanceRequestController");
const { badRequest, notFound, forbidden, searchRegex, paginate } = require("../utils/http");

const VAULT = ["rental_agreement", "tenant_document"];
const populate = [{ path: "uploadedBy", select: "name role" }];

const canView = async (user, doc) => {
  if (user.role === "admin") return true;
  // Every member may check the bill behind an expense.
  if (doc.relatedType === "Expense") return access.isMember(user);
  // Attachments follow the access rules of the record they belong to.
  const parent = { Complaint: complaints, MaintenanceRequest: requests }[doc.relatedType];
  if (parent) {
    return parent.findVisible(user, doc.relatedId).then(() => true, (err) => (err.status === 404 ? false : Promise.reject(err)));
  }
  return access.same(doc.uploadedBy, user._id) || doc.sharedWith.some((id) => access.same(id, user._id));
};

const list = async (req, res) => {
  const { search, category } = req.valid.query;
  const clauses = [{ deletedAt: null, category: category || { $in: VAULT } }];
  if (req.user.role !== "admin") clauses.push({ $or: [{ uploadedBy: req.user._id }, { sharedWith: req.user._id }] });
  if (search) clauses.push({ $or: [{ title: searchRegex(search) }, { originalName: searchRegex(search) }] });
  const result = await paginate(Doc, { $and: clauses }, req.valid.query, { populate });
  res.json({
    ...result,
    items: result.items.map((d) => {
      const { storedName, sharedWith, ...safe } = d.toObject();
      return { ...safe, canDelete: req.user.role === "admin" || access.same(d.uploadedBy, req.user._id) };
    }),
  });
};

/** Rental agreements and tenant documents are shared with both sides of a tenancy. */
const upload = async (req, res) => {
  if (!req.file) throw badRequest("Choose a file to upload");
  const { category, title, tenancyId } = req.body;
  const filter = { status: "active" };
  if (req.user.role === "tenant") filter.tenant = req.user._id;
  if (req.user.role === "owner") filter.owner = req.user._id;
  if (tenancyId) filter._id = tenancyId;

  let tenancy = null;
  if (req.user.role === "tenant" || tenancyId) {
    tenancy = await Tenancy.findOne(filter);
    if (!tenancy && tenancyId) throw notFound("Tenancy");
  } else if (req.user.role === "owner") throw badRequest("Choose which tenancy this document belongs to");

  const doc = await storeUpload(req.file, {
    uploadedBy: req.user._id,
    category,
    title: title || req.file.originalname,
    sharedWith: tenancy ? [tenancy.tenant, tenancy.owner] : [],
    relatedType: tenancy ? "Tenancy" : "",
    relatedId: tenancy?._id || null,
  });
  if (tenancy) {
    await notify([tenancy.tenant, tenancy.owner], { type: "document", title: "New document", message: `${req.user.name} uploaded "${doc.title}".`, relatedEntityId: doc._id, relatedEntityType: "Document" }, { except: req.user._id });
  }
  await audit(req, "document.uploaded", { entity: doc, summary: doc.title });
  res.status(201).json({ message: "Document uploaded", document: { _id: doc._id, title: doc.title } });
};

const findViewable = async (req) => {
  const doc = await Doc.findOne({ _id: req.params.id, deletedAt: null });
  if (!doc || !(await canView(req.user, doc))) throw notFound("Document");
  return doc;
};

const download = async (req, res) => {
  const doc = await findViewable(req);
  const file = pathFor(doc.storedName);
  if (!fs.existsSync(file)) throw notFound("File");
  res.set("Content-Type", doc.mimeType);
  res.set("Cache-Control", "private, no-store");
  res.attachment(doc.originalName);
  fs.createReadStream(file).pipe(res);
};

const remove = async (req, res) => {
  const doc = await findViewable(req);
  if (req.user.role !== "admin" && !access.same(doc.uploadedBy, req.user._id)) throw forbidden("Only the uploader can remove this file");
  if (!VAULT.includes(doc.category)) throw badRequest("Attachments are kept with their record");
  doc.deletedAt = new Date();
  await doc.save();
  await audit(req, "document.removed", { entity: doc, summary: doc.title });
  res.json({ message: "Document removed" });
};

module.exports = { list, upload, download, remove };
