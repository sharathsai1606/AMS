const router = require("express").Router();
const c = require("../controllers/authController");
const { authenticate, sessionUser } = require("../middleware/auth");
const { z, validate, text, email, password, phone } = require("../middleware/validate");

router.post("/check-email", validate({ body: { email } }), c.checkEmail);
router.post(
  "/register",
  validate({
    body: {
      name: text(100),
      email,
      phone,
      password,
      confirmPassword: z.string().optional(),
      flatNumber: text(40),
      // Admin and staff accounts can only be created by an administrator.
      role: z.enum(["tenant", "owner"], { error: "Role must be tenant or owner" }).default("tenant"),
    },
  }),
  c.register
);
router.get("/verify-email", validate({ query: { token: text(200) } }), c.verifyEmail);
router.post("/resend-verification", validate({ body: { email } }), c.resendVerification);
router.post("/login", validate({ body: { email, password: z.string().min(1).max(200) } }), c.login);
router.post("/forgot-password", validate({ body: { email } }), c.forgotPassword);
router.post("/reset-password/:token", validate({ body: { password, confirmPassword: z.string() } }), c.resetPassword);

router.post("/logout", authenticate, c.logout);
router.get("/session", sessionUser);
router.get("/me", authenticate, c.me);
router.patch("/me", authenticate, validate({ body: { name: text(100).optional(), phone: phone.optional() } }), c.updateProfile);
router.post(
  "/change-password",
  authenticate,
  validate({ body: { currentPassword: z.string().min(1), newPassword: password } }),
  c.changePassword
);

module.exports = router;
