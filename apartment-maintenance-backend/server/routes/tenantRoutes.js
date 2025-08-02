const express = require("express");
const router = express.Router();

const {
  createTenantPayment,
  getTenantsByOwner,
  updateTenantPayment,
  deleteTenant,
  getTenantPaymentDetailsByName
} = require("../controllers/tenantPaymentController");

const authMiddleware = require("../middleware/authMiddleware");

router.use(authMiddleware); // Protect all tenant routes

// POST /api/tenants – Create new tenant rent info
router.post("/", createTenantPayment);

// GET /api/tenants – Get all tenants for the logged-in owner
router.get("/", getTenantsByOwner);

router.get("/payment-details/:tenantName",authMiddleware, getTenantPaymentDetailsByName);

// PUT /api/tenants/:flat – Update tenant rent or due date
router.put("/:flat", updateTenantPayment);

// DELETE /api/tenants/:flat – Remove tenant from a flat
router.delete("/:flat", deleteTenant);



module.exports = router;
