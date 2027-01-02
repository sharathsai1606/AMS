const router = require("express").Router();
const c = require("../controllers/maintenanceScheduleController");
const { authenticate, authorize } = require("../middleware/auth");
const { z, validate, idParam, text, optionalText, money, bool, date } = require("../middleware/validate");

const amount = money.refine((n) => n > 0, "Amount must be more than zero");

router.use(authenticate, authorize("admin"));
router.get("/", c.listSchedules);
router.post(
  "/generate",
  validate({
    body: {
      month: text(30),
      amount,
      dueDate: date,
      useFlatAmounts: bool.optional(),
      kind: z.enum(["monthly", "special"]).optional(),
      title: optionalText(100),
    },
  }),
  c.createScheduleAndRecords
);
router.put("/default-amount", validate({ body: { amount } }), c.setDefaultAmount);
router.put("/:id/amount", idParam, validate({ body: { amount, reason: text(300) } }), c.changeAmount);

module.exports = router;
