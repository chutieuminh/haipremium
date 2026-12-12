import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Op } from 'sequelize';
import { env, sequelize } from '../../config.js';
import { AppError, success } from '../../common/http.js';
import { audit } from '../../common/audit.js';
import { hashToken } from '../../common/tokens.js';
import { PasswordResetToken, RefreshToken, User } from '../../models.js';
import { isWithinBcryptLimit, normalizeEmailAddress } from '../../services/validation.js';
import { sendPasswordResetEmail } from '../../services/passwordReset.js';

const GENERIC_REQUEST_MESSAGE = 'Nếu email này có tài khoản, hướng dẫn đặt lại mật khẩu sẽ được gửi trong ít phút.';
const TOKEN_TTL_MS = 60 * 60 * 1000;

export const requestPasswordReset = async (req, res) => {
  const email = normalizeEmailAddress(req.body.email);
  // Respond before account lookup or email delivery to avoid account enumeration by response timing.
  res.set('Cache-Control', 'no-store');
  success(res, null, GENERIC_REQUEST_MESSAGE);

  void (async () => {
    const user = await User.findOne({ where: { email, status: 'active' } });
    if (!user || !env.resendApiKey || !env.passwordResetEmailFrom) return;
    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);
    await sequelize.transaction(async (transaction) => {
      await PasswordResetToken.destroy({ where: { userId: user.id, [Op.or]: [{ usedAt: { [Op.ne]: null } }, { expiresAt: { [Op.lt]: new Date() } }] }, transaction });
      await PasswordResetToken.update({ usedAt: new Date() }, { where: { userId: user.id, usedAt: null, expiresAt: { [Op.gte]: new Date() } }, transaction });
      await PasswordResetToken.create({ userId: user.id, tokenHash, expiresAt }, { transaction });
    });
    try {
      await sendPasswordResetEmail({ email: user.email, fullName: user.fullName, token: rawToken, frontendUrl: env.frontendUrl, apiKey: env.resendApiKey, from: env.passwordResetEmailFrom });
    } catch (error) {
      await PasswordResetToken.update({ usedAt: new Date() }, { where: { tokenHash, usedAt: null } }).catch(() => {});
      console.error('Không thể gửi email đặt lại mật khẩu:', error.code || error.message);
    }
  })().catch((error) => console.error('Không thể xử lý yêu cầu đặt lại mật khẩu:', error.code || error.message));
};

export const resetPassword = async (req, res) => {
  const { token, newPassword, confirmPassword } = req.body;
  if (!isWithinBcryptLimit(newPassword) || newPassword.length < 8) {
    throw new AppError('Mật khẩu phải từ 8 ký tự và không vượt quá 72 byte.', 422);
  }
  if (newPassword !== confirmPassword) throw new AppError('Mật khẩu nhập lại không khớp.', 422);

  const tokenHash = hashToken(token);
  const candidate = await PasswordResetToken.findOne({ where: { tokenHash, usedAt: null, expiresAt: { [Op.gt]: new Date() } } });
  if (!candidate) throw new AppError('Liên kết đã hết hạn hoặc đã được sử dụng. Vui lòng yêu cầu liên kết mới.', 400);
  const passwordHash = await bcrypt.hash(newPassword, 12);
  const result = await sequelize.transaction(async (transaction) => {
    const resetRecord = await PasswordResetToken.findOne({ where: { tokenHash }, transaction, lock: transaction.LOCK.UPDATE });
    if (!resetRecord || resetRecord.usedAt || resetRecord.expiresAt <= new Date()) return null;
    const user = await User.findByPk(resetRecord.userId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!user || user.status !== 'active') return null;

    const usedAt = new Date();
    user.passwordHash = passwordHash;
    await user.save({ transaction });
    await PasswordResetToken.update({ usedAt }, { where: { userId: user.id, usedAt: null }, transaction });
    await RefreshToken.update({ revokedAt: usedAt }, { where: { userId: user.id, revokedAt: null }, transaction });
    return user;
  });

  if (!result) throw new AppError('Liên kết đã hết hạn hoặc đã được sử dụng. Vui lòng yêu cầu liên kết mới.', 400);
  req.user = result;
  await audit(req, 'AUTH_PASSWORD_RESET', 'User', result.id);
  res.set('Cache-Control', 'no-store');
  return success(res, null, 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới.');
};
