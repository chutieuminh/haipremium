import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env, sequelize } from '../../config.js';
import { Cart, RefreshToken, User } from '../../models.js';
import { audit } from '../../common/audit.js';
import { AppError, success } from '../../common/http.js';
import { clearRefreshCookie, hashToken, setRefreshCookie } from '../../common/tokens.js';
import { safeUser } from '../../common/serializers.js';
import {
  isValidPhoneNumber,
  isWithinBcryptLimit,
  normalizeEmailAddress,
  normalizePhoneNumber,
} from '../../services/validation.js';
import { createSession, rotateSession } from './session.service.js';

// Precomputed cost-12 bcrypt hash used when email does not exist to prevent timing enumeration.
const DUMMY_PASSWORD_HASH = '$2b$12$8Pzn0PGcfYVgScqHrLOyg.AR6Gn6a6LWj9W6BLCR43E/suULHmV9.';

const sendSession = (res, session, message, status = 200) => {
  res.set('Cache-Control', 'no-store');
  setRefreshCookie(res, session.refreshToken, session.maxAgeMs);
  return success(res, { user: safeUser(session.user), accessToken: session.accessToken }, message, status);
};

export const register = async (req, res) => {
  const fullName = String(req.body.fullName || '').trim();
  const email = normalizeEmailAddress(req.body.email);
  const phone = normalizePhoneNumber(req.body.phone);
  const { password, confirmPassword } = req.body;

  if (!isWithinBcryptLimit(password) || password.length < 8) {
    throw new AppError('Mật khẩu phải từ 8 ký tự và không vượt quá 72 byte.', 422);
  }
  if (confirmPassword !== undefined && confirmPassword !== password) {
    throw new AppError('Mật khẩu nhập lại không khớp.', 422);
  }
  if (!isValidPhoneNumber(phone)) {
    throw new AppError('Số điện thoại không hợp lệ (cần 8–15 chữ số).', 422);
  }

  const exists = await User.findOne({ where: { email } });
  if (exists) throw new AppError('Email này đã được sử dụng.', 409);

  const passwordHash = await bcrypt.hash(password, 12);
  let session;
  try {
    session = await sequelize.transaction(async (transaction) => {
      const user = await User.create({ fullName, email, phone, passwordHash, role: 'customer' }, { transaction });
      await Cart.create({ userId: user.id }, { transaction });
      return createSession(user, transaction);
    });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      throw new AppError('Email này đã được sử dụng.', 409);
    }
    throw error;
  }

  await audit({ ip: req.ip, user: session.user }, 'AUTH_REGISTER', 'User', session.user.id);
  return sendSession(res, session, 'Đăng ký tài khoản thành công.', 201);
};

export const login = async (req, res) => {
  const email = normalizeEmailAddress(req.body.email);
  const password = req.body.password;

  if (typeof password !== 'string' || !isWithinBcryptLimit(password)) {
    await bcrypt.compare('invalid-password', DUMMY_PASSWORD_HASH);
    throw new AppError('Email hoặc mật khẩu không chính xác.', 401);
  }

  // Read user and verify bcrypt outside any DB transaction/row lock to avoid holding locks during CPU work.
  const candidate = await User.findOne({ where: { email } });
  const hashToCheck = candidate?.passwordHash || DUMMY_PASSWORD_HASH;
  const passwordMatches = await bcrypt.compare(password, hashToCheck);

  if (!candidate || !passwordMatches) {
    await audit({ ip: req.ip, user: candidate || null }, 'AUTH_LOGIN_FAILED', 'User', candidate?.id || null, { email });
    throw new AppError('Email hoặc mật khẩu không chính xác.', 401);
  }

  if (candidate.status !== 'active') {
    await audit({ ip: req.ip, user: candidate }, 'AUTH_LOGIN_BLOCKED', 'User', candidate.id);
    throw new AppError('Tài khoản đã bị khóa.', 403);
  }

  const session = await sequelize.transaction(async (transaction) => {
    const user = await User.findByPk(candidate.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!user || user.passwordHash !== candidate.passwordHash) {
      throw new AppError('Email hoặc mật khẩu không chính xác.', 401);
    }
    if (user.status !== 'active') {
      throw new AppError('Tài khoản đã bị khóa.', 403);
    }
    return createSession(user, transaction);
  });

  await audit({ ip: req.ip, user: session.user }, 'AUTH_LOGIN', 'User', session.user.id);
  return sendSession(res, session, 'Đăng nhập thành công.');
};

export const refreshSession = async (req, res) => {
  const token = req.cookies.hp_refresh;
  if (!token) throw new AppError('Không tìm thấy phiên đăng nhập.', 401);

  let payload;
  try {
    payload = jwt.verify(token, env.jwtRefreshSecret);
  } catch {
    clearRefreshCookie(res);
    throw new AppError('Phiên đăng nhập đã hết hạn.', 401);
  }

  if (payload.type !== 'refresh') {
    clearRefreshCookie(res);
    throw new AppError('Phiên đăng nhập không hợp lệ.', 401);
  }

  const result = await sequelize.transaction(async (transaction) => {
    // Lock the user before the session, consistently with password changes.
    const user = await User.findByPk(payload.sub, { transaction, lock: transaction.LOCK.UPDATE });
    if (!user || user.status !== 'active') {
      return { error: new AppError('Tài khoản không khả dụng.', 401) };
    }

    const record = await RefreshToken.findOne({
      where: { tokenHash: hashToken(token), userId: user.id, revokedAt: null },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!record) {
      // If a valid signed refresh token with sid no longer matches tokenHash, revoke its session family (reuse protection).
      if (payload.sid) {
        await RefreshToken.update(
          { revokedAt: new Date() },
          { where: { id: payload.sid, userId: user.id, revokedAt: null }, transaction },
        );
      }
      return { error: new AppError('Phiên đăng nhập không còn hiệu lực.', 401), reused: Boolean(payload.sid) };
    }

    if (record.expiresAt < new Date()) {
      record.revokedAt = new Date();
      await record.save({ transaction });
      return { error: new AppError('Phiên đăng nhập không còn hiệu lực.', 401) };
    }

    return { session: await rotateSession(user, record, transaction) };
  });

  if (result.error) {
    clearRefreshCookie(res);
    if (result.reused) {
      await audit({ ip: req.ip, user: { id: payload.sub } }, 'AUTH_REFRESH_REUSE_DETECTED', 'User', payload.sub, { sid: payload.sid });
    }
    throw result.error;
  }

  return sendSession(res, result.session, 'Làm mới phiên đăng nhập thành công.');
};

export const logout = async (req, res) => {
  let actorUserId = null;
  let revoked = false;

  const token = req.cookies.hp_refresh;
  if (token) {
    let payload;
    try { payload = jwt.verify(token, env.jwtRefreshSecret); } catch { /* invalid cookie */ }
    if (payload?.type === 'refresh') {
      actorUserId = payload.sub;
      const where = payload.sid ? { id: payload.sid, userId: payload.sub, revokedAt: null } : { tokenHash: hashToken(token), revokedAt: null };
      await RefreshToken.update({ revokedAt: new Date() }, { where });
      revoked = true;
    }
  }

  // Fallback to Bearer access token if refresh cookie was not sent.
  if (!revoked) {
    const header = req.headers.authorization || '';
    const [scheme, bearer] = header.split(' ');
    if (scheme === 'Bearer' && bearer) {
      let accessPayload;
      try { accessPayload = jwt.verify(bearer, env.jwtAccessSecret); } catch { /* invalid bearer */ }
      if (accessPayload?.type === 'access' && accessPayload.sid) {
        actorUserId = accessPayload.sub;
        await RefreshToken.update(
          { revokedAt: new Date() },
          { where: { id: accessPayload.sid, userId: accessPayload.sub, revokedAt: null } },
        );
      }
    }
  }

  clearRefreshCookie(res);
  if (actorUserId) {
    await audit({ ip: req.ip, user: { id: actorUserId } }, 'AUTH_LOGOUT', 'User', actorUserId);
  }
  return success(res, null, 'Đã đăng xuất.');
};

export const getCurrentUser = async (req, res) => success(res, safeUser(req.user));

export const updateProfile = async (req, res) => {
  if (req.body.fullName !== undefined) req.user.fullName = String(req.body.fullName).trim();
  if (req.body.phone !== undefined) {
    const normalized = normalizePhoneNumber(req.body.phone);
    req.user.phone = normalized || null;
  }
  await req.user.save();
  await audit(req, 'AUTH_PROFILE_UPDATED', 'User', req.user.id);
  return success(res, safeUser(req.user), 'Cập nhật thông tin thành công.');
};

export const changePassword = async (req, res) => {
  const { currentPassword, newPassword, confirmPassword } = req.body;
  if (!isWithinBcryptLimit(newPassword) || newPassword.length < 8) {
    throw new AppError('Mật khẩu vượt quá giới hạn cho phép.', 422);
  }
  if (confirmPassword !== undefined && confirmPassword !== newPassword) {
    throw new AppError('Mật khẩu mới nhập lại không khớp.', 422);
  }
  if (newPassword === currentPassword) {
    throw new AppError('Mật khẩu mới phải khác mật khẩu hiện tại.', 422);
  }

  const currentValid = await bcrypt.compare(currentPassword, req.user.passwordHash);
  if (!currentValid) throw new AppError('Mật khẩu hiện tại không chính xác.', 422);

  const nextHash = await bcrypt.hash(newPassword, 12);
  await sequelize.transaction(async (transaction) => {
    const user = await User.findByPk(req.user.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!user || user.passwordHash !== req.user.passwordHash) {
      throw new AppError('Mật khẩu hiện tại không chính xác.', 422);
    }
    user.passwordHash = nextHash;
    await user.save({ transaction });
    await RefreshToken.update({ revokedAt: new Date() }, { where: { userId: user.id, revokedAt: null }, transaction });
  });

  clearRefreshCookie(res);
  await audit(req, 'AUTH_PASSWORD_CHANGED', 'User', req.user.id);
  return success(res, null, 'Đổi mật khẩu thành công. Vui lòng đăng nhập lại.');
};
