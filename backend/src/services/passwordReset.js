import { DataTypes } from 'sequelize';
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
  const query = sequelize.getQueryInterface();
  const existing = await query.describeTable('password_reset_tokens');
  const columns = {
    purpose: { type: DataTypes.STRING(12), allowNull: true },
    otpDigest: { type: DataTypes.STRING(64), allowNull: true },
    otpSentAt: { type: DataTypes.DATE, allowNull: true },
    otpAttempts: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
  };
  for (const [name, definition] of Object.entries(columns)) {
    if (existing[name]) continue;
    try {
      await query.addColumn('password_reset_tokens', name, definition);
    } catch (error) {
      if ((error.original?.code || error.parent?.code) !== 'ER_DUP_FIELDNAME') throw error;
    }
  }
}

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

export async function sendAccountCodeEmail({ email, fullName, code, apiKey, from, registration }) {
  const action = registration ? 'xác minh đăng ký' : 'đặt lại mật khẩu';
  const name = registration ? 'bạn' : fullName || 'bạn';
  const safeName = escapeHtml(name);
  const safeCode = escapeHtml(code);
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(10000),
    body: JSON.stringify({
      from,
      to: [email],
      subject: `Mã ${action} Hải Premium`,
      text: `Xin chào ${name},\n\nMã ${action} của bạn là: ${code}\nMã có hiệu lực 10 phút. Nhập mã trên trang Hải Premium.\n\nNếu bạn không yêu cầu, hãy bỏ qua email này.`,
      html: `<p>Xin chào ${safeName},</p><p>Mã ${action} của bạn là:</p><p style="font-size:28px;font-weight:700;letter-spacing:5px;color:#0369a1">${safeCode}</p><p>Mã có hiệu lực 10 phút. Nhập mã trên trang Hải Premium.</p><p>Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>`,
    }),
  });
  if (!response.ok) {
    const error = new Error(`Email provider rejected account code (${response.status}).`);
    error.code = 'ACCOUNT_CODE_EMAIL_FAILED';
    throw error;
  }
}
