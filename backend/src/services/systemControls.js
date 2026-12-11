import { Op } from 'sequelize';
import { AppError } from '../common/http.js';
import { Setting } from '../models.js';

export const DEFAULT_MAINTENANCE_MESSAGE =
  'Hệ thống đang bảo trì nâng cấp dịch vụ. Vui lòng quay lại sau ít phút hoặc liên hệ Zalo hỗ trợ.';

const CONTROL_KEYS = ['maintenance_mode', 'maintenance_message', 'registration_locked'];
const CACHE_TTL_MS = 5000;

let cached = null;
let expiresAt = 0;

export const invalidateSystemControlsCache = () => {
  cached = null;
  expiresAt = 0;
};

export async function getSystemControls({ fresh = false } = {}) {
  const now = Date.now();
  if (!fresh && cached && now < expiresAt) return cached;
  try {
    const rows = await Setting.findAll({
      where: { key: { [Op.in]: CONTROL_KEYS } },
      attributes: ['key', 'value'],
    });
    const map = Object.fromEntries(rows.map((item) => [item.key, item.value]));
    const result = {
      maintenanceMode: map.maintenance_mode === 'true',
      maintenanceMessage: (map.maintenance_message || '').trim() || DEFAULT_MAINTENANCE_MESSAGE,
      registrationLocked: map.registration_locked === 'true',
    };
    cached = result;
    expiresAt = Date.now() + CACHE_TTL_MS;
    return result;
  } catch {
    throw new AppError('Không thể kiểm tra trạng thái hệ thống. Vui lòng thử lại sau.', 503);
  }
}

export async function saveSystemControls({ maintenanceMode, maintenanceMessage, registrationLocked }, transaction) {
  const entries = [];
  if (maintenanceMode !== undefined) {
    entries.push({ key: 'maintenance_mode', value: maintenanceMode ? 'true' : 'false', type: 'boolean' });
  }
  if (maintenanceMessage !== undefined) {
    const cleaned = String(maintenanceMessage ?? '').trim().slice(0, 600) || DEFAULT_MAINTENANCE_MESSAGE;
    entries.push({ key: 'maintenance_message', value: cleaned, type: 'text' });
  }
  if (registrationLocked !== undefined) {
    entries.push({ key: 'registration_locked', value: registrationLocked ? 'true' : 'false', type: 'boolean' });
  }
  for (const item of entries) {
    await Setting.upsert(item, { transaction });
  }
  invalidateSystemControlsCache();
}
