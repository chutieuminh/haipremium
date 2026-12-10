import { env } from '../../config.js';
import { RefreshToken } from '../../models.js';
import { decodeDurationMs, hashToken, signAccessToken, signRefreshToken } from '../../common/tokens.js';

export const rotateSession = async (user, record, transaction) => {
  const refreshToken = signRefreshToken(user, record.id);
  record.tokenHash = hashToken(refreshToken);
  record.expiresAt = new Date(Date.now() + decodeDurationMs(env.jwtRefreshExpiresIn));
  await record.save({ transaction });
  return { user, refreshToken, accessToken: signAccessToken(user, record.id, record.tokenHash) };
};

export const createSession = async (user, transaction) => {
  const record = await RefreshToken.create({
    userId: user.id, tokenHash: hashToken(signRefreshToken(user)),
    expiresAt: new Date(Date.now() + decodeDurationMs(env.jwtRefreshExpiresIn)),
  }, { transaction });
  return rotateSession(user, record, transaction);
};
