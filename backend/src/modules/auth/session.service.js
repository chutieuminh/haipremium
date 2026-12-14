import crypto from 'node:crypto';
import { env } from '../../config.js';
import { RefreshToken } from '../../models.js';
import { decodeDurationMs, getTokenExpiryDate, hashToken, signAccessToken, signRefreshToken } from '../../common/tokens.js';

export const rotateSession = async (user, record, transaction) => {
  const refreshToken = signRefreshToken(user, record.id);
  const expiresAt = getTokenExpiryDate(refreshToken, env.jwtRefreshExpiresIn);
  record.previousTokenHash = record.tokenHash;
  record.rotatedAt = new Date();
  record.tokenHash = hashToken(refreshToken);
  record.expiresAt = expiresAt;
  await record.save({ transaction });
  return {
    user,
    refreshToken,
    accessToken: signAccessToken(user, record.id, record.tokenHash),
    maxAgeMs: Math.max(0, expiresAt.getTime() - Date.now()),
  };
};

export const createSession = async (user, transaction) => {
  const record = await RefreshToken.create({
    userId: user.id,
    tokenHash: crypto.randomBytes(32).toString('hex'),
    expiresAt: new Date(Date.now() + decodeDurationMs(env.jwtRefreshExpiresIn)),
  }, { transaction });
  return rotateSession(user, record, transaction);
};
