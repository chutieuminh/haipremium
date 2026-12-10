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
  const match = String(value).match(/^(\d+)([smhd])$/i);
  if (!match) return 7 * 24 * 60 * 60 * 1000;
  const amount = Number(match[1]);
  const units = { s: 1000, m: 60000, h: 3600000, d: 86400000 };
  return amount * units[match[2].toLowerCase()];
};

export const setRefreshCookie = (res, token) => {
  res.cookie("hp_refresh", token, {
    httpOnly: true,
    secure: env.nodeEnv === "production",
    sameSite: "lax",
    maxAge: decodeDurationMs(env.jwtRefreshExpiresIn),
    path: "/api/v1/auth",
  });
};

export const clearRefreshCookie = (res) => {
  res.clearCookie("hp_refresh", {
    httpOnly: true,
    secure: env.nodeEnv === "production",
    sameSite: "lax",
    path: "/api/v1/auth",
  });
};
