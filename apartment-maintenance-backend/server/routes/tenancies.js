const router = require("express").Router();
const c = require("../controllers/tenancyController");
const { authenticate, authorize } = require("../middleware/auth");
const { z, validate, idParam, objectId, money, date } = require("../middleware/validate");

const dueDay = z.coerce.number().int().min(1).max(31).optional();
const manage = authorize("admin", "owner");

router.use(authenticate);
router.get("/", validate({ query: { status: z.enum(["active", "ended"]).optional() } }), c.list);
router.get("/candidates", manage, c.candidates);
router.post("/", manage, validate({ body: { propertyId: objectId, tenantId: objectId, rent: money, dueDay, startDate: date.optional() } }), c.create);
router.patch("/:id", manage, idParam, validate({ body: { rent: money.optional(), dueDay } }), c.update);
router.post("/:id/end", manage, idParam, c.end);

module.exports = router;
