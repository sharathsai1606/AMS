const router = require("express").Router();
const c = require("../controllers/documentController");
const { authenticate, authorize } = require("../middleware/auth");
const upload = require("../middleware/upload");
const { z, validate, idParam, objectId, optionalText, paging } = require("../middleware/validate");

const category = z.enum(["rental_agreement", "tenant_document"]);

router.use(authenticate);
router.get("/", authorize("admin", "owner", "tenant"), validate({ query: { ...paging, category: category.optional() } }), c.list);
router.post(
  "/",
  authorize("admin", "owner", "tenant"),
  upload.single("file"),
  validate({ body: { category, title: optionalText(150), tenancyId: objectId.optional() } }),
  c.upload
);
router.get("/:id/download", idParam, c.download);
router.delete("/:id", idParam, c.remove);

module.exports = router;
