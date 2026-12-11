import bcrypt from 'bcryptjs';
import { AppError } from './http.js';
import { audit } from './audit.js';
import { isWithinBcryptLimit } from '../services/validation.js';

export async function verifyStepUpPassword(req, actionLabel = 'SUPER_ADMIN_ACTION') {
  const raw = req.body?.superAdminPassword ?? req.headers['x-admin-password'];
  if (typeof raw !== 'string' || !raw.length) {
    throw new AppError(
      'Vui lòng nhập mật khẩu Super Admin để xác nhận thao tác này.',
      422,
      [{ field: 'superAdminPassword', message: 'Vui lòng nhập mật khẩu Super Admin để xác nhận.' }],
    );
  }
  const hash = req.user?.passwordHash;
  const valid = Boolean(hash && isWithinBcryptLimit(raw) && await bcrypt.compare(raw, hash));
  if (!valid) {
    await audit(req, 'ADMIN_STEPUP_FAILED', 'User', req.user?.id || null, { action: actionLabel });
    throw new AppError(
      'Mật khẩu xác nhận Super Admin không chính xác.',
      422,
      [{ field: 'superAdminPassword', message: 'Mật khẩu xác nhận Super Admin không chính xác.' }],
    );
  }
}
