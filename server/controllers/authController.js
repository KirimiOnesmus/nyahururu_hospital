const { User, Researcher, TokenBlacklist } = require("../sequelize/models");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { AppError, asyncHandler, sendSuccess } = require("../utils/appError");
const audit = require("../services/auditService");
const {
  MAX_FAILED_LOGIN_ATTEMPTS,
  LOCK_DURATION_MS,
} = require("../constants/authConfig");
const {
  signAccessToken,
  signResearcherAccessToken,
  signRefreshToken,
  setAuthCookies,
  revokeAuthSession,
} = require("../utils/tokenService");
const { startSession, assertSessionActive } = require("../services/activeSessionService");
const { z } = require("zod");
const { sendAdministratorContactRequest } = require("../utils/emailServices");

const adminContactRequestSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(255),
  message: z.string().trim().min(10).max(2000),
  website: z.string().max(200).optional(),
}).strict();

exports.contactAdministrator = asyncHandler(async (req, res) => {
  const parsed = adminContactRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError("Enter your name, a valid email address, and a request of 10 to 2,000 characters.", 400,
      parsed.error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })));
  }

  const { name, email, message, website } = parsed.data;
  // Silently accept honeypot submissions without forwarding them to staff.
  if (website?.trim()) return sendSuccess(res, 202, "Your request has been sent to the administrator team.");

  const admins = await User.findAll({
    where: { role: ["admin", "superadmin"], isActive: true, emailVerified: true },
    attributes: ["email"],
  });
  const configuredRecipients = (process.env.ADMIN_CONTACT_EMAILS || "")
    .split(",")
    .map((address) => address.trim().toLowerCase())
    .filter(Boolean);
  const recipients = [...new Set([
    ...admins.map((admin) => admin.email?.trim().toLowerCase()).filter(Boolean),
    ...configuredRecipients,
  ])];
  if (!recipients.length) throw new AppError("The administrator contact channel is temporarily unavailable. Please try again later.", 503);

  const deliveries = await Promise.all(recipients.map((recipient) =>
    sendAdministratorContactRequest({ recipient, name, email, message }),
  ));
  if (!deliveries.some(Boolean)) {
    throw new AppError("We could not send your request just now. Please try again later.", 503);
  }

  return sendSuccess(res, 202, "Your request has been sent to the administrator team.");
});


exports.login = asyncHandler(async (req, res) => {
  const { email, password, rememberMe = false } = req.body;

  if (!email || !password) {
    throw new AppError("Email and password are required.", 400);
  }

  const user = await User.findOne({ where: { email: email.toLowerCase() } });

  const genericError = () => new AppError("Invalid email or password.", 401);

  if (!user) {
    await bcrypt.compare(password, "$2a$12$invalidsaltinvalidsaltinvalidsal");
    audit.log({
      req,
      action: "login_failed",
      resource: "User",
      description: "Authentication failed — unknown email",
      severity: "high",
      actor: { userId: null, userName: null, userEmail: email, userRole: null },
    });
    throw genericError();
  }


  if (user.lockUntil && user.lockUntil > Date.now()) {
    const minutesLeft = Math.ceil((user.lockUntil - Date.now()) / 60000);
    throw new AppError(
      `Too many failed login attempts. Try again in ${minutesLeft} minute(s).`,
      423
    );
  }

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) {
    user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
    const locked = user.failedLoginAttempts >= MAX_FAILED_LOGIN_ATTEMPTS;
    if (locked) {
      user.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
      user.failedLoginAttempts = 0;
    }
    await user.save();
    audit.log({
      req,
      action: "login_failed",
      resource: "User",
      resourceId: user.id,
      description: locked
        ? `Account locked after repeated failures — ${user.email}`
        : `Invalid password — ${user.email}`,
      severity: locked ? "critical" : "high",
      actor: { userId: user.id, userName: user.name, userEmail: user.email, userRole: user.role },
    });
    throw genericError();
  }


  if (!user.emailVerified) {
    throw new AppError(
      "Please verify your email before logging in. Check your inbox for the verification link.",
      403
    );
  }

  if (user.isActive === false) {
    throw new AppError("Your account has been deactivated. Contact an administrator.", 403);
  }

  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  user.lastLogin = new Date();
  await user.save();

  const { token: accessToken } = signAccessToken(user);
  await startSession({ req, res, accountId: user.id, collection: "users" });
  const { token: refreshToken } = signRefreshToken(user, { collection: "users", rememberMe: rememberMe === true });


  setAuthCookies(res, accessToken, refreshToken, { rememberMe: rememberMe === true });

  audit.log({
    req,
    action: "login",
    resource: "User",
    resourceId: user.id,
    description: `${user.name || user.email} logged in`,
    severity: "info",
  });

return sendSuccess(res, 200, "Login successful", {
  mustChangePassword: !!user.mustChangePassword,
  user: {
    id: user.id,
    name: user.name,
    role: user.role,
  },
});
});


exports.me = asyncHandler(async (req, res) => {
  return sendSuccess(res, 200, "OK", {
    user: {
      id: req.user.id,
      name: req.user.name,
      role: req.user.role,
    },
    mustChangePassword: !!req.user.mustChangePassword,
  });
});


exports.logout = asyncHandler(async (req, res) => {
  await revokeAuthSession(req, res);

  audit.log({
    req,
    action: "logout",
    resource: "User",
    description: "User session ended",
    severity: "info",
  });

  return sendSuccess(res, 200, "Logged out successfully");
});


exports.refresh = asyncHandler(async (req, res) => {
  const refreshToken = req.cookies?.refreshToken;
  if (!refreshToken) throw new AppError("No refresh token provided.", 401);

  let decoded;
  try {
    decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
  } catch {
    throw new AppError("Invalid or expired refresh token. Please log in again.", 401);
  }

  if (decoded.type !== "refresh") {
    throw new AppError("Invalid token type.", 401);
  }

  const blacklisted = await TokenBlacklist.findOne({ where: { jti: decoded.jti } });
  if (blacklisted) throw new AppError("This session has been revoked. Please log in again.", 401);

  const isResearcher = decoded.collection === "researchers";
  const collection = isResearcher ? "researchers" : "users";
  const account = isResearcher
    ? await Researcher.findByPk(decoded.id)
    : await User.findByPk(decoded.id);
  if (!account || account.isActive === false) {
    throw new AppError("Account not found or deactivated.", 401);
  }

  if (!(await assertSessionActive(req, res, { id: account.id, collection, jti: decoded.jti }))) {
    return res.status(401).json({
      success: false,
      code: "SESSION_ACTIVE_ELSEWHERE",
      message: "This session ended because your account became active in another device, browser, or tab.",
    });
  }


  await TokenBlacklist.upsert({
    jti: decoded.jti,
    expiresAt: new Date(decoded.exp * 1000),
  });

  const { token: accessToken } = isResearcher
    ? signResearcherAccessToken(account)
    : signAccessToken(account);
  const rememberMe = decoded.rememberMe !== false;
  const { token: newRefreshToken } = signRefreshToken(account, { collection, rememberMe });
  setAuthCookies(res, accessToken, newRefreshToken, { rememberMe });

  return sendSuccess(res, 200, "Token refreshed");
});
