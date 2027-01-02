const router = require("express").Router();
const c = require("../controllers/disputeController");
const Dispute = require("../models/Dispute");
const { authenticate, authorize } = require("../middleware/auth");
const { z, validate, idParam, objectId, text, paging } = require("../middleware/validate");

const status = z.enum(Dispute.STATUSES);
const resident = authorize("owner", "tenant");

router.use(authenticate);
router.post(
  "/",
  resident,
  validate({ body: { description: text(3000), against: objectId, propertyId: objectId.optional() } }),
  c.create
);
router.get("/", authorize("admin"), validate({ query: { ...paging, status: status.optional() } }), c.getAll);
router.get("/my", resident, c.getMine);
router.patch("/:id/status", authorize("admin"), idParam, validate({ body: { status } }), c.updateStatus);
router.post("/:id/comments", authorize("admin", "owner", "tenant"), idParam, validate({ body: { text: text(1000) } }), c.addComment);

module.exports = router;
