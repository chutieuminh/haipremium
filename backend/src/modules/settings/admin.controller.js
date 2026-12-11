import { sequelize } from "../../config.js";
import { Setting } from "../../models.js";

import { AppError, success } from '../../common/http.js';
import { audit } from '../../common/audit.js';
import { isValidEmailAddress } from '../../services/validation.js';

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
    const raw = typeof incoming === 'object' && incoming !== null ? incoming.value : incoming;
    if (typeof raw !== 'string' || raw.length > 10000) throw new AppError('Giá trị cài đặt không hợp lệ.', 422);
    const value = ['warranty_policy', 'terms'].includes(key) ? raw : raw.trim();
    if (value && key === 'support_email' && !isValidEmailAddress(value)) {
      throw new AppError('Email hỗ trợ không hợp lệ.', 422);
    }
    if (value && key === 'hotline' && value.length > 60) {
      throw new AppError('Hotline không được vượt quá 60 ký tự.', 422);
    }
    if (value && ['telegram_url','zalo_url'].includes(key)) {
      try { if (!['https:','http:'].includes(new URL(value).protocol)) throw new Error(); }
      catch { throw new AppError('Đường dẫn liên hệ không hợp lệ.', 422); }
    }
    updates.push({key,value,type:'text'});
  }
  const applied = [];
  await sequelize.transaction(async transaction => {
    for (const item of updates) {
      const existing = await Setting.findOne({where:{key:item.key},transaction,lock:transaction.LOCK.UPDATE});
      if (existing?.type === 'secret') continue;
      await Setting.upsert(item, { transaction });
      applied.push(item.key);
    }
  });
  if (applied.length) {
    await audit(req, 'SETTINGS_UPDATED', 'Setting', null, { keys: applied });
  }
  return success(res, null, 'Đã cập nhật cài đặt website.');
};
