const router = require("express").Router();
const c = require("../controllers/paymentController");
const records = require("../controllers/maintenanceRecordController");
const { authenticate, authorize } = require("../middleware/auth");
const { z, validate, idParam, text, optionalText, paging } = require("../middleware/validate");

const query = validate({
  query: {
    ...paging,
    status: z.enum(["created", "pending", "completed", "failed", "reversed"]).optional(),
    type: z.enum(["rent", "maintenance"]).optional(),
    period: z.string().regex(/^\d{4}-\d{2}$/).optional(),
    flat: optionalText(40),
  },
});

router.use(authenticate, authorize("admin", "owner", "tenant"));
router.get("/", query, c.list);
router.get("/export", query, c.exportCsv);
router.get("/rent-schedule", authorize("tenant"), c.myRentSchedule);
router.get("/owner-summary", authorize("owner"), c.ownerSummary);
router.get("/:id/receipt", idParam, c.receipt);
router.post("/:id/reverse", authorize("admin"), idParam, validate({ body: { reason: text(300) } }), records.reverse);

module.exports = router;
