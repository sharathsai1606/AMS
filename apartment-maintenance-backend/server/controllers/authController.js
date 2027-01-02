const bcrypt = require("bcryptjs");
const User = require("../models/User");
const env = require("../config/env");
const mail = require("../services/mail");
const emailCheck = require("../services/emailCheck");
const audit = require("../services/audit");
const { notify, notifyAdmins } = require("../services/notify");
const { newToken, hashToken } = require("../services/tokens");
const { signToken, setSessionCookie, clearSessionCookie } = require("../middleware/auth");
const { HttpError, badRequest, conflict, forbidden, searchRegex, escapeRegex } = require("../utils/http");

const ROUNDS = env.isTest ? 4 : 12;
const HOUR = 3600000;
// Compared against when the email is unknown, so timing does not reveal accounts.
const DUMMY_HASH = bcrypt.hashSync("unused-placeholder", ROUNDS);

const hashPassword = (password) => bcrypt.hash(password, ROUNDS);

// Accounts created before emails were lower-cased still match.
const findByEmail = (email) => User.findOne({ email: new RegExp(`^${escapeRegex(email)}$`, "i") });

const issueVerification = async (user) => {
  const { raw, hash } = newToken();
  user.verificationToken = hash;
  user.verificationTokenExpires = new Date(Date.now() + 24 * HOUR);
  await user.save();
  await mail.sendVerificationEmail(user, raw);
};

const issueReset = async (user, { invite = false } = {}) => {
  const { raw, hash } = newToken();
  user.resetPasswordToken = hash;
  user.resetPasswordExpires = new Date(Date.now() + (invite ? 72 : 1) * HOUR);
  await user.save();
  await mail.sendResetPasswordEmail(user, raw, invite);
};

const startSession = (res, user) => {
  const token = signToken(user);
  setSessionCookie(res, token);
  return token;
};

const requireSignup = () => {
  if (!env.features.publicSignup) throw forbidden("Accounts are created by the apartment committee. Ask them to add you.");
};

const checkEmail = async (req, res) => {
  requireSignup();
  const { email } = req.body;
  if (await findByEmail(email)) throw conflict("Email already exists");
  const reason = await emailCheck.rejectionReason(email);
  if (reason) throw new HttpError(422, reason);
  res.json({ message: "Email is available and valid" });
};

const register = async (req, res) => {
  requireSignup();
  const { name, email, phone, password, confirmPassword, flatNumber, role } = req.body;
  if (confirmPassword !== undefined && confirmPassword !== password) throw badRequest("Passwords do not match");
  if (await findByEmail(email)) throw conflict("Email already exists");
  const reason = await emailCheck.rejectionReason(email);
  if (reason) throw new HttpError(422, reason);

  const user = new User({ name, email, phone, flatNumber, role, password: await hashPassword(password) });
  // Saved first: only a failed email may be reported as "account created".
  await user.save();
  let emailSent = true;
  try {
    await issueVerification(user);
  } catch (err) {
    console.error("Verification email failed:", err.message);
    emailSent = false;
  }
  await audit(req, "account.registered", { entity: user, actor: user._id, summary: `${name} registered as ${role}` });
  await notifyAdmins({
    type: "account",
    title: "New registration",
    message: `${name} registered as ${role} (flat ${flatNumber}). Assign the flat once verified.`,
    relatedEntityId: user._id,
    relatedEntityType: "User",
  });
  res.status(201).json({
    message: emailSent
      ? "Registration successful. Check your email to verify your account."
      : "Account created, but the verification email could not be sent. Use “Resend verification” shortly.",
    userId: user._id,
  });
};

const verifyEmail = async (req, res) => {
  const user = await User.findOne({
    verificationToken: hashToken(req.valid.query.token),
    verificationTokenExpires: { $gt: new Date() },
  });
  if (!user) throw badRequest("This verification link is invalid or has expired");
  user.isVerified = true;
  user.verificationToken = null;
  user.verificationTokenExpires = null;
  await user.save();
  await audit(req, "account.verified", { entity: user, actor: user._id, summary: `${user.name} verified their email` });
  res.json({ message: "Email verified successfully" });
};

const resendVerification = async (req, res) => {
  const user = await findByEmail(req.body.email);
  if (user && !user.isVerified && user.isActive !== false) {
    await issueVerification(user).catch((err) => console.error("Resend failed:", err.message));
  }
  res.json({ message: "If that account still needs verification, a new link has been sent." });
};

const login = async (req, res) => {
  const { email, password } = req.body;
  const user = await findByEmail(email).select("+password");
  const matches = await bcrypt.compare(password, user?.password || DUMMY_HASH);
  if (!user || !matches) throw new HttpError(401, "Invalid email or password");
  if (user.isActive === false) throw new HttpError(403, "This account has been deactivated", "ACCOUNT_INACTIVE");
  if (!user.isVerified) {
    throw new HttpError(403, "Email not verified. Please verify your email before signing in.", "EMAIL_NOT_VERIFIED");
  }
  if (user.role === "staff" && !env.features.staff) throw forbidden("Maintenance staff accounts are switched off");
  const token = startSession(res, user);
  res.json({ token, user: user.toSafeJSON(), features: env.features });
};

const logout = async (req, res) => {
  // Bumping the version invalidates every token issued to this account.
  await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
  clearSessionCookie(res);
  res.json({ message: "Signed out" });
};

const me = async (req, res) => res.json({ user: req.user.toSafeJSON() });

const updateProfile = async (req, res) => {
  req.user.set(req.body);
  await req.user.save();
  res.json({ message: "Profile updated", user: req.user.toSafeJSON() });
};

const changePassword = async (req, res) => {
  const user = await User.findById(req.user._id).select("+password");
  if (!(await bcrypt.compare(req.body.currentPassword, user.password))) {
    throw badRequest("Your current password is not correct");
  }
  user.password = await hashPassword(req.body.newPassword);
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  const token = startSession(res, user);
  await audit(req, "account.password_changed", { entity: user });
  await notify(user._id, { type: "account", title: "Password changed", message: "Your password was changed. Contact the administrator if this was not you." });
  res.json({ message: "Password changed", token });
};

const forgotPassword = async (req, res) => {
  const user = await findByEmail(req.body.email);
  if (user && user.isActive !== false) {
    await issueReset(user).catch((err) => console.error("Reset email failed:", err.message));
  }
  res.json({ message: "If an account exists for that address, a reset link has been sent." });
};

const resetPassword = async (req, res) => {
  const { password, confirmPassword } = req.body;
  if (password !== confirmPassword) throw badRequest("Passwords do not match");
  const user = await User.findOne({
    resetPasswordToken: hashToken(req.params.token),
    resetPasswordExpires: { $gt: new Date() },
  });
  if (!user) throw badRequest("This reset link is invalid or has expired");
  user.password = await hashPassword(password);
  user.resetPasswordToken = null;
  user.resetPasswordExpires = null;
  // Receiving the emailed link proves ownership of the address.
  user.isVerified = true;
  user.verificationToken = null;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  await audit(req, "account.password_reset", { entity: user, actor: user._id });
  res.json({ message: "Password has been reset. You can now sign in." });
};

module.exports = {
  checkEmail, register, verifyEmail, resendVerification, login, logout, me,
  updateProfile, changePassword, forgotPassword, resetPassword,
  hashPassword, issueReset, findByEmail, searchRegex,
};
