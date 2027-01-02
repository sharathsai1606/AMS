const router = require("express").Router();
const c = require("../controllers/expenseController");
const Expense = require("../models/Expense");
const { authenticate, authorize } = require("../middleware/auth");
const upload = require("../middleware/upload");
const { z, validate, idParam, text, optionalText, money, date, entryDate, paging } = require("../middleware/validate");

const category = z.enum(Expense.CATEGORIES);
const query = validate({ query: { ...paging, category: category.optional(), from: date.optional(), to: date.optional() } });
const fields = {
  title: text(150),
  category,
  amount: money.refine((n) => n > 0, "Amount must be more than zero"),
  expenseDate: entryDate,
  vendor: optionalText(150),
  description: optionalText(2000),
  paymentMethod: z.enum(Expense.METHODS).optional(),
  reference: optionalText(100),
};
const partial = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.optional()]));

router.use(authenticate, authorize("admin"));
router.get("/", query, c.list);
router.get("/export", query, c.exportCsv);
router.post("/", upload.single("receipt"), validate({ body: fields }), c.create);
router.put("/:id", idParam, upload.single("receipt"), validate({ body: partial }), c.update);
router.delete("/:id", idParam, validate({ body: { reason: optionalText(300) } }), c.voidExpense);

module.exports = router;
