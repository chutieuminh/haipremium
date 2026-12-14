import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Op } from 'sequelize';
import { env, sequelize } from '../../config.js';
import { AppError, success } from '../../common/http.js';
import { audit } from '../../common/audit.js';
import { hashToken } from '../../common/tokens.js';
import { Cart, PasswordResetToken, RefreshToken, User } from '../../models.js';
import { isValidPhoneNumber, isWithinBcryptLimit, normalizeEmailAddress, normalizePhoneNumber } from '../../services/validation.js';
import { sendPasswordResetEmail } from '../../services/passwordReset.js';
import { assertUniquePhone } from './phone.service.js';
import { getSystemControls } from '../../services/systemControls.js';

const GENERIC_REQUEST_MESSAGE = 'Nếu email này có tài khoản, hướng dẫn đặt lại mật khẩu sẽ được gửi trong ít phút.';
const TOKEN_TTL_MS = 60 * 60 * 1000;
const EMAIL_COOLDOWN_MS = 60 * 1000;

export function sendAccountPasswordLink(email, { registration = false } = {}) {
  void (async () => {
    if (!env.resendApiKey || !env.passwordResetEmailFrom) {
      console.error('Chưa cấu hình gửi email xác thực tài khoản.');
      return;
    }
    let user = await User.findOne({ where: { email } });
    if (!user && registration) {
      const passwordHash = await bcrypt.hash(randomBytes(32).toString('hex'), 12);
      [user] = await User.findOrCreate({
        where: { email },
        defaults: { fullName: 'Chờ xác minh', passwordHash, registrationPending: true },
      });
    }
    if (!user) return;

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = hashToken(rawToken);
    const issued = await sequelize.transaction(async (transaction) => {
      const account = await User.findByPk(user.id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!account || account.email !== email || account.status !== 'active'
          || (registration && !account.registrationPending)) return null;
      const now = Date.now();
      const recent = await PasswordResetToken.findOne({
        where: { userId: account.id, createdAt: { [Op.gte]: new Date(now - EMAIL_COOLDOWN_MS) } },
        transaction,
      });
      if (recent) return null;
      await PasswordResetToken.destroy({
        where: { userId: account.id, expiresAt: { [Op.lt]: new Date(now) } },
        transaction,
      });
      const token = await PasswordResetToken.create({
        userId: account.id, tokenHash, expiresAt: new Date(now + TOKEN_TTL_MS),
      }, { transaction });
      return { account, token };
    });
    if (!issued) return;
    const { account, token } = issued;
    try {
      await sendPasswordResetEmail({
        email: account.email, fullName: account.fullName, token: rawToken,
        frontendUrl: env.frontendUrl, apiKey: env.resendApiKey, from: env.passwordResetEmailFrom,
        registration: account.registrationPending,
      });
    } catch (error) {
      await PasswordResetToken.update({ usedAt: new Date() }, { where: { tokenHash, usedAt: null } }).catch(() => {});
      console.error('Không thể gửi email đặt lại mật khẩu:', error.code || error.message);
      return;
    }
    await PasswordResetToken.update({ usedAt: new Date() }, {
      where: { userId: account.id, usedAt: null, id: { [Op.lt]: token.id } },
    });
  })().catch((error) => console.error('Không thể xử lý yêu cầu đặt lại mật khẩu:', error.code || error.message));
}

export const requestPasswordReset = async (req, res) => {
  res.set('Cache-Control', 'no-store');
  success(res, null, GENERIC_REQUEST_MESSAGE);
  sendAccountPasswordLink(normalizeEmailAddress(req.body.email));
};

export const resetPassword = async (req, res) => {
  const { token, newPassword, confirmPassword, fullName, phone } = req.body;
  if (!isWithinBcryptLimit(newPassword) || newPassword.length < 8) {
    throw new AppError('Mật khẩu phải từ 8 ký tự và không vượt quá 72 byte.', 422);
  }
  if (newPassword !== confirmPassword) throw new AppError('Mật khẩu nhập lại không khớp.', 422);

  const tokenHash = hashToken(token);
  const candidate = await PasswordResetToken.findOne({ where: { tokenHash, usedAt: null, expiresAt: { [Op.gt]: new Date() } } });
  if (!candidate) throw new AppError('Liên kết đã hết hạn hoặc đã được sử dụng. Vui lòng yêu cầu liên kết mới.', 400);
  const hasRegistrationDetails = typeof fullName === 'string' && fullName.trim().length >= 2
    && fullName.trim().length <= 120 && typeof phone === 'string' && isValidPhoneNumber(phone);
  const controls = hasRegistrationDetails ? await getSystemControls({ fresh: true }) : null;
  const passwordHash = await bcrypt.hash(newPassword, 12);
  const result = await sequelize.transaction(async (transaction) => {
    const user = await User.findByPk(candidate.userId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!user || user.status !== 'active') return null;
    const resetRecord = await PasswordResetToken.findOne({ where: { tokenHash }, transaction, lock: transaction.LOCK.UPDATE });
    if (!resetRecord || resetRecord.userId !== user.id || resetRecord.usedAt || resetRecord.expiresAt <= new Date()) return null;

    const usedAt = new Date();
    const registration = user.registrationPending;
    if (registration) {
      if (user.role !== 'customer' || !hasRegistrationDetails) {
        throw new AppError('Vui lòng nhập họ tên và số điện thoại hợp lệ để hoàn tất đăng ký.', 422);
      }
      if (controls.registrationLocked) throw new AppError('Đăng ký tài khoản đang tạm khóa.', 503);
      await assertUniquePhone(phone, { transaction, lock: transaction.LOCK.UPDATE, excludeUserId: user.id });
      user.fullName = fullName.trim();
      user.phone = normalizePhoneNumber(phone);
      user.registrationPending = false;
      await Cart.create({ userId: user.id }, { transaction });
    }
    user.passwordHash = passwordHash;
    await user.save({ transaction });
    await PasswordResetToken.update({ usedAt }, { where: { userId: user.id, usedAt: null }, transaction });
    await RefreshToken.update({ revokedAt: usedAt }, { where: { userId: user.id, revokedAt: null }, transaction });
    return { user, registration };
  });

  if (!result) throw new AppError('Liên kết đã hết hạn hoặc đã được sử dụng. Vui lòng yêu cầu liên kết mới.', 400);
  req.user = result.user;
  await audit(req, result.registration ? 'AUTH_REGISTER' : 'AUTH_PASSWORD_RESET', 'User', result.user.id);
  res.set('Cache-Control', 'no-store');
  return success(res, { registration: Boolean(result.registration) }, result.registration
    ? 'Đăng ký thành công. Vui lòng đăng nhập.'
    : 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới.');
};
