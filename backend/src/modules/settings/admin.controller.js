import { sequelize } from "../../config.js";
import { Setting } from "../../models.js";

import { AppError, success } from '../../common/http.js';
import { audit } from '../../common/audit.js';

export const getSettings = async (_req, res) => {
  const settings = await Setting.findAll({ order: [['key', 'ASC']] });
  return success(res, Object.fromEntries(settings.map((item) => [item.key, { value: item.type === 'secret' ? '••••••••' : item.value, type: item.type }])));
};

export const putSettings = async (req, res) => {
  const keys = new Set(['site_name','slogan','support_email','hotline','telegram_url','zalo_url','warranty_policy','terms']);
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) throw new AppError('Cài đặt không hợp lệ.', 422);
  const updates = [];
  for (const [key, incoming] of Object.entries(req.body)) {
    if (!keys.has(key)) continue;
    const value = typeof incoming === 'object' && incoming !== null ? incoming.value : incoming;
    if (typeof value !== 'string' || value.length > 10000) throw new AppError('Giá trị cài đặt không hợp lệ.', 422);
    if (value && ['telegram_url','zalo_url'].includes(key)) {
      try { if (!['https:','http:'].includes(new URL(value).protocol)) throw new Error(); }
      catch { throw new AppError('Đường dẫn liên hệ không hợp lệ.', 422); }
    }
    updates.push({key,value,type:'text'});
  }
  await sequelize.transaction(async transaction => {
    for (const item of updates) {
      const existing = await Setting.findOne({where:{key:item.key},transaction,lock:transaction.LOCK.UPDATE});
      if (existing?.type === 'secret') continue;
      await Setting.upsert(item, { transaction });
    }
  });
  await audit(req, 'SETTINGS_UPDATED', 'Setting', null, { keys: Object.keys(req.body) });
  return success(res, null, 'Đã cập nhật cài đặt website.');
};
