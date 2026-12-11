import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../config.js";

export const hashToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");

export const signAccessToken = (user, sessionId, version) =>
  jwt.sign(
    {
      sub: user.id,
      role: user.role,
      email: user.email,
      type: "access",
      sid: sessionId,
      ver: version,
    },
    env.jwtAccessSecret,
    { expiresIn: env.jwtAccessExpiresIn },
  );

export const signRefreshToken = (user, sessionId) =>
  jwt.sign(
    { sub: user.id, type: "refresh", sid: sessionId, jti: crypto.randomUUID() },
    env.jwtRefreshSecret,
    { expiresIn: env.jwtRefreshExpiresIn },
  );

export const decodeDurationMs = (value) => {
  const match = String(value).match(/^(\d+)([smhdw])$/i);
  if (match) {
    const amount = Number(match[1]);
    const units = { s: 1000, m: 60000, h: 3600000, d: 86400000, w: 604800000 };
    return amount * units[match[2].toLowerCase()];
  }
  const numericSeconds = Number(value);
  if (Number.isFinite(numericSeconds) && numericSeconds > 0) return numericSeconds * 1000;
  return 7 * 24 * 60 * 60 * 1000;
};

export const getTokenExpiryDate = (token, fallbackDuration = env.jwtRefreshExpiresIn) => {
  const decoded = jwt.decode(token);
  if (decoded && typeof decoded === "object" && Number.isFinite(decoded.exp)) {
    return new Date(decoded.exp * 1000);
  }
  return new Date(Date.now() + decodeDurationMs(fallbackDuration));
};

export const setRefreshCookie = (res, token, maxAgeMs) => {
  const resolvedMaxAge = Number.isFinite(maxAgeMs)
    ? Math.max(0, maxAgeMs)
    : Math.max(0, getTokenExpiryDate(token, env.jwtRefreshExpiresIn).getTime() - Date.now());
  res.cookie("hp_refresh", token, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    maxAge: resolvedMaxAge,
    path: "/api/v1/auth",
  });
};

export const clearRefreshCookie = (res) => {
  res.clearCookie("hp_refresh", {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: "/api/v1/auth",
  });
};
