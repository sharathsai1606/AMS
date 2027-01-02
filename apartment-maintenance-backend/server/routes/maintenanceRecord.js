const router = require("express").Router();
const c = require("../controllers/maintenanceRecordController");
const { authenticate, authorize } = require("../middleware/auth");
const { z, validate, idParam, objectId, text, optionalText, money, entryDate, filled } = require("../middleware/validate");

const query = validate({
  query: {
    ownerId: objectId.optional(),
    scheduleId: objectId.optional(),
    status: z.enum(["paid", "unpaid"]).optional(),
    flat: optionalText(40),
    period: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  },
});

router.use(authenticate, authorize("admin", "owner"));
router.get("/", query, c.list);
router.get("/summary", query, c.summary);
router.get("/export", query, c.exportCsv);
router.put(
  "/:id/mark-paid",
  authorize("admin"),
  idParam,
  validate({ body: { amount: money.optional(), reference: optionalText(100), paymentDate: entryDate.optional(), method: optionalText(40) } }),
  c.markPaid
);
router.put("/:id/amount", authorize("admin"), idParam, validate({ body: { amount: filled(money), reason: text(300) } }), c.setAmount);

module.exports = router;
