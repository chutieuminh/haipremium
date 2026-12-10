import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { body } from 'express-validator';
import { env, sequelize } from '../config.js';
import { Cart, RefreshToken, User } from '../models.js';
import { authenticate, validate } from '../middleware.js';
import {
  AppError, asyncHandler, clearRefreshCookie, decodeDurationMs, hashToken,
  safeUser, setRefreshCookie, signAccessToken, signRefreshToken, success,
} from '../utils.js';

const router = express.Router();

const rotateSession = async (user, record, transaction) => {
  const refreshToken = signRefreshToken(user, record.id);
  record.tokenHash = hashToken(refreshToken);
  record.expiresAt = new Date(Date.now() + decodeDurationMs(env.jwtRefreshExpiresIn));
  await record.save({ transaction });
  return { user, refreshToken, accessToken: signAccessToken(user, record.id, record.tokenHash) };
};
const createSession = async (user, transaction) => {
  const record = await RefreshToken.create({
    userId: user.id, tokenHash: hashToken(signRefreshToken(user)),
    expiresAt: new Date(Date.now() + decodeDurationMs(env.jwtRefreshExpiresIn)),
  }, { transaction });
  return rotateSession(user, record, transaction);
};
const sendSession = (res, session, message) => {
  res.set('Cache-Control', 'no-store');
  setRefreshCookie(res, session.refreshToken);
  return success(res, { user: safeUser(session.user), accessToken: session.accessToken }, message);
};
router.post('/register', [
  body('fullName').trim().isLength({ min: 2, max: 120 }).withMessage('Họ tên phải có ít nhất 2 ký tự.'),
  body('email').isEmail().normalizeEmail().withMessage('Email không hợp lệ.'),
  body('phone').optional({ checkFalsy: true }).trim().isLength({ min: 8, max: 30 }).withMessage('Số điện thoại không hợp lệ.'),
  body('password').isString().isLength({ min: 8, max: 72 }).withMessage('Mật khẩu phải có ít nhất 8 ký tự.'),
], validate, asyncHandler(async (req, res) => {
  const { fullName, email, phone, password } = req.body;
  if (typeof password !== 'string' || Buffer.byteLength(password) > 72) throw new AppError('Mật khẩu vượt quá giới hạn cho phép.', 422);
  const exists = await User.findOne({ where: { email } });
  if (exists) throw new AppError('Email này đã được sử dụng.', 409);
  const passwordHash = await bcrypt.hash(password, 12);
  const session = await sequelize.transaction(async transaction => {
    const user = await User.create({ fullName, email, phone, passwordHash, role: 'customer' }, { transaction });
    await Cart.create({ userId: user.id }, { transaction });
    return createSession(user, transaction);
  });
  return sendSession(res, session, 'Đăng ký tài khoản thành công.');
}));

router.post('/login', [
  body('email').isEmail().normalizeEmail().withMessage('Email không hợp lệ.'),
  body('password').isString().notEmpty().withMessage('Vui lòng nhập mật khẩu.'),
], validate, asyncHandler(async (req, res) => {
  const session = await sequelize.transaction(async transaction => {
    const user = await User.findOne({ where: { email: req.body.email }, transaction, lock: transaction.LOCK.UPDATE });
    if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) throw new AppError('Email hoặc mật khẩu không chính xác.', 401);
    if (user.status !== 'active') throw new AppError('Tài khoản đã bị khóa.', 403);
    return createSession(user, transaction);
  });
  return sendSession(res, session, 'Đăng nhập thành công.');
}));

router.post('/refresh', asyncHandler(async (req, res) => {
  const token = req.cookies.hp_refresh;
  if (!token) throw new AppError('Không tìm thấy phiên đăng nhập.', 401);
  let payload;
  try {
    payload = jwt.verify(token, env.jwtRefreshSecret);
  } catch {
    clearRefreshCookie(res);
    throw new AppError('Phiên đăng nhập đã hết hạn.', 401);
  }
  if (payload.type !== 'refresh') throw new AppError('Phiên đăng nhập không hợp lệ.', 401);
  const session = await sequelize.transaction(async transaction => {
    // Lock the user before the session, consistently with password changes.
    const user = await User.findByPk(payload.sub, { transaction, lock: transaction.LOCK.UPDATE });
    if (!user || user.status !== 'active') throw new AppError('Tài khoản không khả dụng.', 401);
    const record = await RefreshToken.findOne({ where: { tokenHash: hashToken(token), userId: user.id, revokedAt: null }, transaction, lock: transaction.LOCK.UPDATE });
    if (!record || record.expiresAt < new Date()) throw new AppError('Phiên đăng nhập không còn hiệu lực.', 401);
    return rotateSession(user, record, transaction);
  });
  return sendSession(res, session, 'Làm mới phiên đăng nhập thành công.');
}));

router.post('/logout', asyncHandler(async (req, res) => {
  const token = req.cookies.hp_refresh;
  if (token) {
    let payload;
    try { payload = jwt.verify(token, env.jwtRefreshSecret); } catch { /* invalid cookie */ }
    if (payload?.type === 'refresh') {
      const where = payload.sid ? { id: payload.sid, userId: payload.sub, revokedAt: null } : { tokenHash: hashToken(token), revokedAt: null };
      await RefreshToken.update({ revokedAt: new Date() }, { where });
    }
  }
  clearRefreshCookie(res);
  return success(res, null, 'Đã đăng xuất.');
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => success(res, safeUser(req.user))));

router.put('/profile', authenticate, [
  body('fullName').optional().trim().isLength({ min: 2, max: 120 }).withMessage('Họ tên không hợp lệ.'),
  body('phone').optional({ checkFalsy: true }).trim().isLength({ min: 8, max: 30 }).withMessage('Số điện thoại không hợp lệ.'),
], validate, asyncHandler(async (req, res) => {
  const allowed = ['fullName', 'phone'];
  for (const key of allowed) if (req.body[key] !== undefined) req.user[key] = req.body[key];
  await req.user.save();
  return success(res, safeUser(req.user), 'Cập nhật thông tin thành công.');
}));

router.put('/change-password', authenticate, [
  body('currentPassword').isString().notEmpty().withMessage('Vui lòng nhập mật khẩu hiện tại.'),
  body('newPassword').isString().isLength({ min: 8, max: 72 }).withMessage('Mật khẩu mới phải có ít nhất 8 ký tự.'),
], validate, asyncHandler(async (req, res) => {
  if (typeof req.body.newPassword !== 'string' || Buffer.byteLength(req.body.newPassword) > 72) throw new AppError('Mật khẩu vượt quá giới hạn cho phép.', 422);
  await sequelize.transaction(async transaction => {
    const user = await User.findByPk(req.user.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!(await bcrypt.compare(req.body.currentPassword, user.passwordHash))) throw new AppError('Mật khẩu hiện tại không chính xác.', 422);
    user.passwordHash = await bcrypt.hash(req.body.newPassword, 12);
    await user.save({ transaction });
    await RefreshToken.update({ revokedAt: new Date() }, { where: { userId: user.id, revokedAt: null }, transaction });
  });
  clearRefreshCookie(res);
  return success(res, null, 'Đổi mật khẩu thành công. Vui lòng đăng nhập lại.');
}));

export default router;
