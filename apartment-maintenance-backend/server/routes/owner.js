const express = require("express");
const router = express.Router();
const { getOwnerDashboard, getTenantsAndFlats, getTenantPaymentDetails } = require("../controllers/ownerController");
const authMiddleware = require("../middleware/authMiddleware");

router.get("/dashboard", authMiddleware, getOwnerDashboard);
router.get("/tenants-and-flats", authMiddleware, getTenantsAndFlats);
router.get("/payment-details/:tenantName", authMiddleware, getTenantPaymentDetails);
router.get("/payment-details/by-flat/:flatNumber", authMiddleware, getTenantPaymentDetails);




module.exports = router;
