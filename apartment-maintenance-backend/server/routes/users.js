const router = require("express").Router();
const c = require("../controllers/userController");
const { authenticate, authorize } = require("../middleware/auth");
const { z, validate, idParam, text, optionalText, email, phone, bool, paging } = require("../middleware/validate");

const roles = z.enum(["admin", "owner", "tenant", "staff"]);
const admin = authorize("admin");

router.use(authenticate);
router.get("/getAll", c.getAllUsers);
router.get("/count", admin, c.getUserCount);
router.get(
  "/",
  admin,
  validate({
    query: {
      ...paging,
      role: roles.optional(),
      flat: optionalText(40),
      status: z.enum(["active", "inactive"]).optional(),
      verified: z.enum(["yes", "no"]).optional(),
    },
  }),
  c.listUsers
);
router.post(
  "/",
  admin,
  validate({
    body: { name: text(100), email, phone, role: roles, flatNumber: optionalText(100), specialization: optionalText(100) },
  }),
  c.createUser
);
router.put(
  "/:id",
  admin,
  idParam,
  validate({
    body: {
      name: text(100).optional(),
      email: email.optional(),
      phone: phone.optional(),
      role: roles.optional(),
      flatNumber: optionalText(100),
      specialization: optionalText(100),
      isActive: bool.optional(),
    },
  }),
  c.updateUser
);
router.patch("/:id/status", admin, idParam, validate({ body: { isActive: bool } }), c.setStatus);
router.delete("/:id", admin, idParam, c.deleteUser);

module.exports = router;
