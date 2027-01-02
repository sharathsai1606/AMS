const router = require("express").Router();
const c = require("../controllers/paypalController");
const { authenticate, authorize } = require("../middleware/auth");
const { z, validate, text } = require("../middleware/validate");

const tenant = authorize("tenant");
const order = validate({ body: { orderID: text(64) } });

router.use(authenticate);
router.get("/config", c.config);
router.post("/create-order", tenant, validate({ body: { period: z.string().regex(/^\d{4}-\d{2}$/).optional() } }), c.createOrder);
router.post("/capture-order", tenant, order, c.captureOrder);
router.post("/cancel-order", tenant, order, c.cancelOrder);

module.exports = router;
