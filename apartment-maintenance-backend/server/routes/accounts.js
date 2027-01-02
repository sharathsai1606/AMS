const router = require("express").Router();
const c = require("../controllers/accountsController");
const Expense = require("../models/Expense");
const access = require("../services/access");
const { authenticate, authorize } = require("../middleware/auth");
const { z, validate, idParam, text, optionalText, money, entryDate, filled } = require("../middleware/validate");
const { forbidden } = require("../utils/http");

const period = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Choose a month");
const admin = authorize("admin");

const membersOnly = async (req, res, next) => {
  if (!(await access.isMember(req.user))) throw forbidden("The accounts open once a flat is linked to your account");
  next();
};

router.use(authenticate, membersOnly);
router.get("/", validate({ query: { period: period.optional() } }), c.view);
router.get("/statement", validate({ query: { period: period.optional(), format: z.enum(["pdf", "csv"]).optional() } }), c.statement);
router.put("/opening", admin, validate({ body: { amount: filled(money), date: entryDate, reason: optionalText(300) } }), c.setOpening);
router.post(
  "/income",
  admin,
  validate({
    body: {
      title: text(150),
      amount: money.refine((n) => n > 0, "Amount must be more than zero"),
      incomeDate: entryDate,
      source: optionalText(150),
      method: z.enum(Expense.METHODS).optional(),
      reference: optionalText(100),
    },
  }),
  c.addIncome
);
router.delete("/income/:id", admin, idParam, validate({ body: { reason: text(300) } }), c.voidIncome);

module.exports = router;
