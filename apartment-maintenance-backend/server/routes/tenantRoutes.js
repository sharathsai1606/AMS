const router = require("express").Router();
const c = require("../controllers/tenancyController");
const { authenticate, authorize } = require("../middleware/auth");
const { validate, objectId, text, optionalText, money, date } = require("../middleware/validate");

const owner = authorize("owner");

router.use(authenticate);
router.post("/", owner, validate({ body: { name: optionalText(100), tenantId: objectId.optional(), flat: text(40), rent: money, dueDate: date } }), c.legacyCreate);
router.get("/", owner, c.legacyList);
router.get("/payment-details/:tenantName", authorize("owner", "tenant"), c.detailsByName);
router.put("/:flat", owner, validate({ body: { rent: money.optional(), dueDate: date.optional() } }), c.legacyUpdate);
router.delete("/:flat", owner, c.legacyDelete);

module.exports = router;
