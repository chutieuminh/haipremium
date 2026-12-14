import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Op } from 'sequelize';
import { env, sequelize } from '../../config.js';
import { AppError, success } from '../../common/http.js';
import { audit } from '../../common/audit.js';
import { hashToken } from '../../common/tokens.js';
import { Cart, PasswordResetToken, RefreshToken, User } from '../../models.js';
import { isValidPhoneNumber, isWithinBcryptLimit, normalizeEmailAddress, normalizePhoneNumber } from '../../services/validation.js';
import { sendAccountCodeEmail } from '../../services/passwordReset.js';
import { assertUniquePhone } from './phone.service.js';
import { getSystemControls } from '../../services/systemControls.js';

const GENERIC_REQUEST_MESSAGE = 'Nếu email đủ điều kiện, bạn sẽ nhận được mã xác minh.';
const CODE_TTL_MS = 10 * 60 * 1000;
const COMPLETION_TTL_MS = 10 * 60 * 1000;
const EMAIL_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;

function digestCode(challengeHash, code) {
  return createHmac('sha256', env.jwtRefreshSecret)
    .update(`account-email-code:v1:${challengeHash}:${code}`)
    .digest('hex');
}

export function sendAccountCode(email, { registration = false } = {}) {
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

    const code = String(randomInt(1_000_000)).padStart(6, '0');
    const tokenHash = hashToken(randomBytes(32));
    const purpose = registration ? 'register' : 'reset';
    const issued = await sequelize.transaction(async (transaction) => {
      const account = await User.findByPk(user.id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!account || account.email !== email || account.status !== 'active'
          || Boolean(account.registrationPending) !== registration) return null;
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
        userId: account.id,
        tokenHash,
        purpose,
        otpDigest: digestCode(tokenHash, code),
        expiresAt: new Date(now + CODE_TTL_MS),
      }, { transaction });
      return { account, token };
    });
    if (!issued) return;
    const { account, token } = issued;
    try {
      await sendAccountCodeEmail({
        email: account.email, fullName: account.fullName, code,
        apiKey: env.resendApiKey, from: env.passwordResetEmailFrom, registration,
      });
    } catch (error) {
      await PasswordResetToken.update({ usedAt: new Date() }, { where: { tokenHash, usedAt: null } }).catch(() => {});
      console.error('Không thể gửi mã xác minh email:', error.code || error.message);
      return;
    }
    await sequelize.transaction(async (transaction) => {
      const current = await User.findByPk(account.id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!current || current.email !== email || current.status !== 'active'
          || Boolean(current.registrationPending) !== registration) return;
      const now = new Date();
      const [sent] = await PasswordResetToken.update({ otpSentAt: now }, {
        where: { id: token.id, usedAt: null, expiresAt: { [Op.gt]: now } }, transaction,
      });
      if (!sent) return;
      await PasswordResetToken.update({ usedAt: now }, {
        where: { userId: account.id, purpose, usedAt: null, otpDigest: { [Op.ne]: null }, id: { [Op.lt]: token.id } },
        transaction,
      });
    });
  })().catch((error) => console.error('Không thể xử lý yêu cầu mã xác minh email:', error.code || error.message));
}

export const requestPasswordReset = async (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!env.resendApiKey || !env.passwordResetEmailFrom) {
    throw new AppError('Tạm thời chưa thể gửi mã xác minh. Vui lòng thử lại sau.', 503);
  }
  success(res, null, GENERIC_REQUEST_MESSAGE, 202);
  sendAccountCode(normalizeEmailAddress(req.body.email));
};

export const verifyAccountCode = async (req, res) => {
  const { email, code, purpose } = req.body;
  const registration = purpose === 'register';
  const token = await sequelize.transaction(async (transaction) => {
    const user = await User.findOne({
      where: { email }, transaction, lock: transaction.LOCK.UPDATE,
    });
    if (!user || user.status !== 'active' || Boolean(user.registrationPending) !== registration) return null;

    const now = new Date();
    const record = await PasswordResetToken.findOne({
      where: { userId: user.id, purpose, usedAt: null, otpSentAt: { [Op.ne]: null }, otpDigest: { [Op.ne]: null }, expiresAt: { [Op.gt]: now } },
      order: [['id', 'DESC']], transaction, lock: transaction.LOCK.UPDATE,
    });
    if (!record || record.otpAttempts >= MAX_ATTEMPTS) return null;

    const actual = Buffer.from(digestCode(record.tokenHash, code), 'hex');
    const expected = Buffer.from(record.otpDigest, 'hex');
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      record.otpAttempts += 1;
      if (record.otpAttempts >= MAX_ATTEMPTS) record.usedAt = now;
      await record.save({ transaction });
      return null;
    }

    const grant = randomBytes(32).toString('hex');
    record.tokenHash = hashToken(grant);
    record.otpDigest = null;
    record.expiresAt = new Date(now.getTime() + COMPLETION_TTL_MS);
    await record.save({ transaction });
    return grant;
  });
  res.set('Cache-Control', 'no-store');
  if (!token) throw new AppError('Mã không đúng hoặc đã hết hiệu lực. Bạn có thể yêu cầu mã mới.', 400);
  return success(res, { token }, 'Đã xác minh mã.');
};

export const resetPassword = async (req, res) => {
  const { token, newPassword, confirmPassword, fullName, phone } = req.body;
  if (!isWithinBcryptLimit(newPassword) || newPassword.length < 8) {
    throw new AppError('Mật khẩu phải từ 8 ký tự và không vượt quá 72 byte.', 422);
  }
  if (newPassword !== confirmPassword) throw new AppError('Mật khẩu nhập lại không khớp.', 422);

  const tokenHash = hashToken(token);
  const invalid = 'Yêu cầu xác minh đã hết hiệu lực. Vui lòng yêu cầu mã mới.';
  const candidate = await PasswordResetToken.findOne({ where: { tokenHash, otpDigest: null, usedAt: null, expiresAt: { [Op.gt]: new Date() } } });
  if (!candidate) throw new AppError(invalid, 400);
  const hasRegistrationDetails = typeof fullName === 'string' && fullName.trim().length >= 2
    && fullName.trim().length <= 120 && typeof phone === 'string' && isValidPhoneNumber(phone);
  const controls = hasRegistrationDetails ? await getSystemControls({ fresh: true }) : null;
  const passwordHash = await bcrypt.hash(newPassword, 12);
  const result = await sequelize.transaction(async (transaction) => {
    const user = await User.findByPk(candidate.userId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!user || user.status !== 'active') return null;
    const resetRecord = await PasswordResetToken.findOne({ where: { tokenHash }, transaction, lock: transaction.LOCK.UPDATE });
    if (!resetRecord || resetRecord.userId !== user.id || resetRecord.usedAt || resetRecord.otpDigest
        || resetRecord.expiresAt <= new Date()) return null;

    const usedAt = new Date();
    const registration = user.registrationPending;
    if (resetRecord.purpose && resetRecord.purpose !== (registration ? 'register' : 'reset')) return null;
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

  if (!result) throw new AppError(invalid, 400);
  req.user = result.user;
  await audit(req, result.registration ? 'AUTH_REGISTER' : 'AUTH_PASSWORD_RESET', 'User', result.user.id);
  res.set('Cache-Control', 'no-store');
  return success(res, { registration: Boolean(result.registration) }, result.registration
    ? 'Đăng ký thành công. Vui lòng đăng nhập.'
    : 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới.');
};
