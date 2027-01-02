const router = require("express").Router();
const c = require("../controllers/propertyController");
const { authenticate, authorize } = require("../middleware/auth");
const { z, validate, idParam, objectId, text, optionalText, money, bool, paging } = require("../middleware/validate");

const fields = {
  block: optionalText(20),
  floor: z.coerce.number().int().min(-5).max(200).optional(),
  owner: objectId.nullable().optional(),
  ownerOccupied: bool.optional(),
  monthlyMaintenance: money.optional(),
  monthlyRent: money.optional(),
  details: optionalText(2000),
  isActive: bool.optional(),
};

router.use(authenticate);
router.get(
  "/",
  validate({
    query: {
      ...paging,
      block: optionalText(20),
      owner: objectId.optional(),
      active: z.enum(["yes", "no"]).optional(),
      occupancy: z.enum(["occupied", "vacant"]).optional(),
    },
  }),
  c.list
);
router.get("/:id", idParam, c.get);
router.post("/", authorize("admin"), validate({ body: { ...fields, flatNumber: text(20) } }), c.create);
router.put("/:id", authorize("admin", "owner"), idParam, validate({ body: { ...fields, flatNumber: text(20).optional() } }), c.update);

module.exports = router;
