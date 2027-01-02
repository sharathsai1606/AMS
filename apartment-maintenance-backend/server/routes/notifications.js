const router = require("express").Router();
const c = require("../controllers/notificationController");
const { authenticate } = require("../middleware/auth");
const { z, validate, idParam, paging } = require("../middleware/validate");

router.use(authenticate);
router.get("/", validate({ query: { ...paging, unread: z.enum(["yes", "no"]).optional() } }), c.list);
router.get("/unread-count", c.count);
router.patch("/read-all", c.markAllRead);
router.patch("/:id/read", idParam, c.markRead);

module.exports = router;
