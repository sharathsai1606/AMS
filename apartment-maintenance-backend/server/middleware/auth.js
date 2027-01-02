const jwt = require("jsonwebtoken");
const env = require("../config/env");
const User = require("../models/User");
const { HttpError, forbidden } = require("../utils/http");

const COOKIE = "ams_session";
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const signToken = (user) =>
  jwt.sign({ id: String(user._id), tv: user.tokenVersion || 0 }, env.jwtSecret, {
    expiresIn: `${env.sessionHours}h`,
  });

const cookieOptions = () => ({ httpOnly: true, sameSite: "lax", secure: env.isProd, path: "/" });

const setSessionCookie = (res, token) =>
  res.cookie(COOKIE, token, { ...cookieOptions(), maxAge: env.sessionHours * 3600 * 1000 });

const clearSessionCookie = (res) => res.clearCookie(COOKIE, cookieOptions());

const unauthorized = (message = "Please sign in to continue") => new HttpError(401, message);

/** Accepts the HttpOnly session cookie (browser) or a Bearer token (API clients). */
const authenticate = async (req, res, next) => {
  const header = req.headers.authorization || "";
  const bearer = header.startsWith("Bearer ") ? header.slice(7) : null;
  const token = bearer || req.cookies?.[COOKIE];
  if (!token) throw unauthorized();

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret, { algorithms: ["HS256"] });
  } catch {
    throw unauthorized("Your session has expired. Please sign in again.");
  }

  const user = payload.id && (await User.findById(payload.id));
  const switchedOff = user?.role === "staff" && !env.features.staff;
  if (!user || switchedOff || user.isActive === false || !user.isVerified || (payload.tv || 0) !== (user.tokenVersion || 0)) {
    throw unauthorized("Your session is no longer valid. Please sign in again.");
  }

  // CSRF defence: a cross-site form cannot add a custom header.
  if (!bearer && !SAFE_METHODS.has(req.method) && req.headers["x-requested-with"] !== "XMLHttpRequest") {
    throw forbidden("Request blocked: missing X-Requested-With header");
  }

  req.user = user;
  next();
};

/** Who is signed in, or null. Lets the app start up without a 401. */
const sessionUser = async (req, res) => {
  try {
    await authenticate(req, res, () => {});
  } catch (err) {
    if (err.status !== 401) throw err;
  }
  res.json({ user: req.user ? req.user.toSafeJSON() : null, features: env.features });
};

const authorize = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) throw forbidden();
  next();
};

module.exports = { authenticate, authorize, sessionUser, signToken, setSessionCookie, clearSessionCookie, COOKIE };
