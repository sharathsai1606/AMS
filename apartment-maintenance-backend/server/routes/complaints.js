const router = require("express").Router();
const c = require("../controllers/complaintController");
const Complaint = require("../models/Complaint");
const { authenticate, authorize } = require("../middleware/auth");
const upload = require("../middleware/upload");
const { z, validate, idParam, objectId, text, optionalText, date, paging } = require("../middleware/validate");

const priority = z.enum(["Low", "Medium", "High"]);
const category = z.enum(Complaint.CATEGORIES);
const status = z.enum(Complaint.STATUSES);
const yesNo = z.enum(["yes", "no"]);

router.use(authenticate);
router.get("/admin/forwarded", authorize("admin"), c.getForwardedComplaintsForAdmin);
router.get("/owner-view", authorize("owner"), c.getComplaintsForOwner);
router.get(
  "/",
  validate({
    query: {
      ...paging,
      status: status.optional(),
      priority: priority.optional(),
      flatNumber: optionalText(40),
      open: yesNo.optional(),
      forwarded: yesNo.optional(),
    },
  }),
  c.getComplaints
);
router.post(
  "/raise",
  authorize("tenant"),
  upload.images([{ name: "image", maxCount: 1 }, { name: "attachments", maxCount: 4 }]),
  validate({
    body: {
      title: text(150),
      description: text(3000),
      priority: priority.default("Low"),
      category: category.default("General"),
      issueDate: date.optional(),
      propertyId: objectId.optional(),
    },
  }),
  c.raiseComplaint
);
router.get("/:id", idParam, c.getComplaint);
router.patch(
  "/:id",
  authorize("tenant"),
  idParam,
  validate({ body: { title: text(150).optional(), description: text(3000).optional(), priority: priority.optional() } }),
  c.updateComplaintById
);
router.patch("/:id/tenant-resolution", authorize("tenant"), idParam, validate({ body: { tenantResolution: yesNo } }), c.tenantResolution);
router.put("/:id/forward", authorize("owner"), idParam, validate({ body: { forwardComment: optionalText(1000) } }), c.forwardToAdmin);
router.post("/:id/forward", authorize("owner"), idParam, validate({ body: { text: text(1000) } }), c.forwardToTenant);
router.post("/:id/comment", idParam, validate({ body: { text: text(1000) } }), c.addCommentToComplaint);
router.put("/:id/status", authorize("admin", "staff", "owner"), idParam, validate({ body: { status, comment: optionalText(1000) } }), c.updateStatus);
router.put("/:id/assign", authorize("admin"), idParam, validate({ body: { assigneeId: objectId, comment: optionalText(1000) } }), c.assign);

module.exports = router;
