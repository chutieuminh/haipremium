import { Op } from 'sequelize';
import { AppError } from '../common/http.js';
import { Setting } from '../models.js';

export const DEFAULT_MAINTENANCE_MESSAGE =
  'Hệ thống đang bảo trì nâng cấp dịch vụ. Vui lòng quay lại sau ít phút hoặc liên hệ Zalo hỗ trợ.';

const CONTROL_KEYS = [
  'maintenance_mode', 'maintenance_message', 'registration_locked', 'orders_enabled',
  'maintenance_starts_at', 'maintenance_ends_at',
];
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
    const scheduleStart = (map.maintenance_starts_at || '').trim();
    const scheduleEnd = (map.maintenance_ends_at || '').trim();
    const startAt = scheduleStart ? Date.parse(`${scheduleStart}:00+07:00`) : NaN;
    const endAt = scheduleEnd ? Date.parse(`${scheduleEnd}:00+07:00`) : NaN;
    const scheduleValid = Number.isFinite(startAt) && Number.isFinite(endAt) && startAt < endAt;
    const scheduledMaintenanceActive = scheduleValid && now >= startAt && now < endAt;
    const maintenanceSchedulePending = scheduleValid && now < startAt;
    const maintenanceMode = map.maintenance_mode === 'true';
    const result = {
      maintenanceMode,
      maintenanceActive: maintenanceMode || scheduledMaintenanceActive,
      maintenanceMessage: (map.maintenance_message || '').trim() || DEFAULT_MAINTENANCE_MESSAGE,
      registrationLocked: map.registration_locked === 'true',
      ordersEnabled: map.orders_enabled !== 'false',
      maintenanceScheduleStart: scheduleStart,
      maintenanceScheduleEnd: scheduleEnd,
      maintenanceScheduleActive: scheduledMaintenanceActive,
      maintenanceSchedulePending,
    };
    cached = result;
    expiresAt = Date.now() + CACHE_TTL_MS;
    return result;
  } catch {
    throw new AppError('Không thể kiểm tra trạng thái hệ thống. Vui lòng thử lại sau.', 503);
  }
}

export async function saveSystemControls({ maintenanceMode, maintenanceMessage, registrationLocked, ordersEnabled, maintenanceScheduleStart, maintenanceScheduleEnd }, transaction) {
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
  if (ordersEnabled !== undefined) {
    entries.push({ key: 'orders_enabled', value: ordersEnabled ? 'true' : 'false', type: 'boolean' });
  }
  if (maintenanceScheduleStart !== undefined) {
    entries.push({ key: 'maintenance_starts_at', value: String(maintenanceScheduleStart || '').trim(), type: 'text' });
  }
  if (maintenanceScheduleEnd !== undefined) {
    entries.push({ key: 'maintenance_ends_at', value: String(maintenanceScheduleEnd || '').trim(), type: 'text' });
  }
  for (const item of entries) {
    await Setting.upsert(item, { transaction });
  }
  invalidateSystemControlsCache();
}
