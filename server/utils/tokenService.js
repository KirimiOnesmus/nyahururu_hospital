"use strict";

const jwt = require("jsonwebtoken");
const crypto = require("crypto");

const ACCESS_TOKEN_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "1d";
const REFRESH_TOKEN_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || "7d";


const cookieOptions = (maxAgeMs) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  // The browser app and API are deployed on different sites (Netlify/Render).
  // Lax cookies are omitted from credentialed cross-site XHR/fetch requests.
  sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
  ...(Number.isFinite(maxAgeMs) ? { maxAge: maxAgeMs } : {}),
  path: "/",
});

const ACCESS_COOKIE_MAX_AGE = 24 * 60 * 60 * 1000; 
const REFRESH_COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000; 
const { revokeRequestSession } = require("../services/activeSessionService");


const signAccessToken = (user) => {
  const jti = crypto.randomUUID();
  const token = jwt.sign(
    { id: user.id, role: user.role, jti },
    process.env.JWT_SECRET,
    { expiresIn: ACCESS_TOKEN_EXPIRES_IN }
  );
  return { token, jti };
};

const signResearcherAccessToken = (researcher) => {
  const jti = crypto.randomUUID();
  const token = jwt.sign(
    { id: researcher.id, role: researcher.role, collection: "researchers", jti },
    process.env.JWT_SECRET,
    { expiresIn: ACCESS_TOKEN_EXPIRES_IN }
  );
  return { token, jti };
};

const signRefreshToken = (user, { collection = "users", rememberMe = true } = {}) => {
  const jti = crypto.randomUUID();
  const token = jwt.sign(
    { id: user.id, role: user.role, collection, jti, type: "refresh", rememberMe },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: REFRESH_TOKEN_EXPIRES_IN }
  );
  return { token, jti };
};

const setAuthCookies = (res, accessToken, refreshToken, { rememberMe = true } = {}) => {
  res.cookie("jwt", accessToken, cookieOptions(rememberMe ? ACCESS_COOKIE_MAX_AGE : undefined));
  res.cookie("refreshToken", refreshToken, cookieOptions(rememberMe ? REFRESH_COOKIE_MAX_AGE : undefined));
};

const clearAuthCookies = (res) => {
  res.clearCookie("jwt", cookieOptions(0));
  res.clearCookie("refreshToken", cookieOptions(0));
};

const blacklistIfValid = async (token, secret) => {
  if (!token || !secret) return;
  const { TokenBlacklist } = require("../sequelize/models");
  try {
    const decoded = jwt.verify(token, secret);
    if (decoded?.jti && decoded?.exp) {
      await TokenBlacklist.upsert({
        jti: decoded.jti,
        expiresAt: new Date(decoded.exp * 1000),
      });
    }
  } catch {
    // Token already invalid or expired.
  }
};

const revokeAuthSession = async (req, res) => {
  const authorization = req.headers?.authorization;
  const accessToken = authorization?.startsWith("Bearer ")
    ? authorization.slice(7)
    : req.cookies?.jwt;
  await blacklistIfValid(accessToken, process.env.JWT_SECRET);
  await blacklistIfValid(req.cookies?.refreshToken, process.env.JWT_REFRESH_SECRET);
  await revokeRequestSession(req, "logout");
  clearAuthCookies(res);
};

module.exports = {
  ACCESS_TOKEN_EXPIRES_IN,
  REFRESH_TOKEN_EXPIRES_IN,
  signAccessToken,
  signResearcherAccessToken,
  signRefreshToken,
  setAuthCookies,
  clearAuthCookies,
  revokeAuthSession,
};
