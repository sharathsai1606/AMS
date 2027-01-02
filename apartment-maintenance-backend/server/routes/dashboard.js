const router = require("express").Router();
const c = require("../controllers/dashboardController");
const { authenticate } = require("../middleware/auth");

router.get("/", authenticate, c.get);

module.exports = router;
