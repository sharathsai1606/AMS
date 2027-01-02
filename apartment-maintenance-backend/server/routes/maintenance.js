const router = require("express").Router();
const c = require("../controllers/maintenanceController");
const { authenticate, authorize } = require("../middleware/auth");
const { idParam } = require("../middleware/validate");

router.use(authenticate, authorize("admin"));
router.get("/", c.getAllMaintenance);
router.get("/:id", idParam, c.getMaintenanceById);
router.post("/", c.retired);
router.put("/:id", c.retired);
router.delete("/:id", c.retired);

module.exports = router;
