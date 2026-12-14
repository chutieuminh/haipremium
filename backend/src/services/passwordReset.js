import { sequelize } from '../config.js';

export const passwordResetTokenDDL = `CREATE TABLE IF NOT EXISTS \`password_reset_tokens\` (
  \`id\` int unsigned NOT NULL AUTO_INCREMENT,
  \`userId\` int unsigned NOT NULL,
  \`tokenHash\` char(64) NOT NULL,
  \`expiresAt\` datetime NOT NULL,
  \`usedAt\` datetime DEFAULT NULL,
  \`createdAt\` datetime NOT NULL,
  \`updatedAt\` datetime NOT NULL,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`password_reset_tokens_token_hash\` (\`tokenHash\`),
  KEY \`password_reset_tokens_user_expiry\` (\`userId\`,\`expiresAt\`),
  CONSTRAINT \`password_reset_tokens_user_fk\` FOREIGN KEY (\`userId\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

export async function ensurePasswordResetTable() {
  try { await sequelize.query('SELECT 1 FROM password_reset_tokens LIMIT 0'); }
  catch (error) {
    if ((error.original?.code || error.parent?.code) !== 'ER_NO_SUCH_TABLE') throw error;
    await sequelize.query(passwordResetTokenDDL);
  }
}

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

export async function sendPasswordResetEmail({ email, fullName, token, frontendUrl, apiKey, from, registration }) {
  const url = new URL('/reset-password', frontendUrl.split(',')[0].trim());
  if (registration) url.searchParams.set('mode', 'register');
  url.hash = new URLSearchParams({ token }).toString();
  const action = registration ? 'Hoàn tất đăng ký' : 'Đặt lại mật khẩu';
  const name = registration ? 'bạn' : fullName || 'bạn';
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(url.toString());
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(10000),
    body: JSON.stringify({
      from,
      to: [email],
      subject: `${action} Hải Premium`,
      text: `Xin chào ${name},\n\n${action} bằng liên kết sau (có hiệu lực trong 60 phút): ${url}\n\nNếu bạn không yêu cầu, hãy bỏ qua email này.`,
      html: `<p>Xin chào ${safeName},</p><p>Liên kết có hiệu lực trong 60 phút.</p><p><a href="${safeUrl}" style="display:inline-block;padding:12px 20px;background:#0785c5;color:#fff;border-radius:8px;text-decoration:none">${action}</a></p><p>Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>`,
    }),
  });
  if (!response.ok) {
    const error = new Error(`Email provider rejected password reset message (${response.status}).`);
    error.code = 'PASSWORD_RESET_EMAIL_FAILED';
    throw error;
  }
}
