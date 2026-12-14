import { sequelize } from '../config.js';
import { Setting, StoreAnnouncement } from '../models.js';

export const storeAnnouncementsDDL = `CREATE TABLE IF NOT EXISTS \`store_announcements\` (
  \`id\` int unsigned NOT NULL AUTO_INCREMENT,
  \`title\` varchar(200) NOT NULL,
  \`message\` text NOT NULL,
  \`type\` enum('general','promotion','policy') NOT NULL DEFAULT 'general',
  \`status\` enum('draft','published','paused') NOT NULL DEFAULT 'draft',
  \`startsAt\` datetime DEFAULT NULL,
  \`endsAt\` datetime DEFAULT NULL,
  \`buttonLabel\` varchar(80) DEFAULT NULL,
  \`buttonUrl\` varchar(500) DEFAULT NULL,
  \`displayFrequency\` enum('once','session') NOT NULL DEFAULT 'once',
  \`createdAt\` datetime NOT NULL,
  \`updatedAt\` datetime NOT NULL,
  PRIMARY KEY (\`id\`),
  KEY \`store_announcements_schedule\` (\`status\`,\`startsAt\`,\`endsAt\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const LEGACY_MIGRATION_KEY = 'store_announcements_legacy_migrated';

function parseLegacyDate(value) {
  if (!value || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}:00+07:00`);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
}

export async function ensureStoreAnnouncements() {
  await sequelize.query(storeAnnouncementsDDL);
  await sequelize.transaction(async (transaction) => {
    const marker = await Setting.findOne({ where: { key: LEGACY_MIGRATION_KEY }, transaction, lock: transaction.LOCK.UPDATE });
    if (marker) return;
    const legacy = await Setting.findAll({
      where: { key: ['notice_enabled', 'notice_title', 'notice_message', 'notice_type', 'notice_start', 'notice_end'] },
      transaction,
    });
    const values = Object.fromEntries(legacy.map((item) => [item.key, item.value || '']));
    if (String(values.notice_message || '').trim()) {
      await StoreAnnouncement.create({
        title: String(values.notice_title || '').trim() || 'Thông báo từ cửa hàng',
        message: String(values.notice_message).trim(),
        type: ['general', 'promotion', 'policy'].includes(values.notice_type) ? values.notice_type : 'general',
        status: values.notice_enabled === 'true' ? 'published' : 'draft',
        startsAt: parseLegacyDate(values.notice_start),
        endsAt: parseLegacyDate(values.notice_end),
        displayFrequency: 'once',
      }, { transaction });
    }
    await Setting.create({ key: LEGACY_MIGRATION_KEY, value: 'true', type: 'text' }, { transaction });
  });
}
