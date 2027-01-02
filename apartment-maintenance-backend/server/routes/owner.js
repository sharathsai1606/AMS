const router = require("express").Router();
const c = require("../controllers/ownerController");
const { authenticate, authorize } = require("../middleware/auth");

router.use(authenticate, authorize("owner"));
router.get("/dashboard", c.getOwnerDashboard);
router.get("/tenants-and-flats", c.getTenantsAndFlats);
router.get("/payment-details/by-flat/:flatNumber", c.getTenantPaymentDetails);
router.get("/payment-details/:tenantName", c.getTenantPaymentDetails);

module.exports = router;
