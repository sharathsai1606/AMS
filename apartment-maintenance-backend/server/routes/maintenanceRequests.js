const router = require("express").Router();
const c = require("../controllers/maintenanceRequestController");
const Request = require("../models/MaintenanceRequest");
const { authenticate, authorize } = require("../middleware/auth");
const upload = require("../middleware/upload");
const { z, validate, idParam, objectId, text, optionalText, date, paging } = require("../middleware/validate");

const priority = z.enum(Request.PRIORITIES);
const category = z.enum(Request.CATEGORIES);
const yesNo = z.enum(["yes", "no"]);
const admin = authorize("admin");
const textBody = validate({ body: { text: text(1500) } });
const reason = validate({ body: { reason: text(500) } });

router.use(authenticate);
router.get(
  "/",
  validate({
    query: {
      ...paging,
      status: z.enum(Request.STATUSES).optional(),
      category: category.optional(),
      priority: priority.optional(),
      assignee: objectId.optional(),
      overdue: yesNo.optional(),
      open: yesNo.optional(),
    },
  }),
  c.list
);
router.post(
  "/",
  authorize("tenant", "owner"),
  upload.images([{ name: "images", maxCount: 5 }]),
  validate({
    body: {
      category,
      title: text(150),
      description: text(3000),
      priority: priority.default("Medium"),
      preferredVisitTime: optionalText(100),
      propertyId: objectId.optional(),
    },
  }),
  c.create
);
router.get("/:id", idParam, c.get);
router.patch("/:id", admin, idParam, validate({ body: { priority: priority.optional(), expectedResolutionAt: date.optional() } }), c.schedule);
router.post("/:id/review", admin, idParam, c.review);
router.post("/:id/assign", admin, idParam, validate({ body: { assigneeId: objectId } }), c.assign);
router.post("/:id/accept", idParam, c.accept);
router.post("/:id/start", idParam, c.start);
router.post("/:id/resolve", idParam, validate({ body: { notes: text(1500) } }), c.resolve);
router.post("/:id/close", idParam, c.close);
router.post("/:id/reopen", idParam, reason, c.reopen);
router.post("/:id/escalate", admin, idParam, reason, c.escalate);
router.post("/:id/comments", idParam, textBody, c.comment);
router.post("/:id/notes", idParam, textBody, c.note);
router.post("/:id/images", idParam, upload.images([{ name: "images", maxCount: 5 }]), c.upload);

module.exports = router;
