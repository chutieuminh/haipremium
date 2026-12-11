import { keys as websiteKeys, defaults, validateWebsiteValue } from '../../services/websiteSettings.js';
import { Op } from 'sequelize';
import { sequelize } from "../../config.js";
import { Setting } from "../../models.js";

import { AppError, success } from '../../common/http.js';
import { audit, buildFieldChanges } from '../../common/audit.js';
import { isValidEmailAddress } from '../../services/validation.js';

export const getSettings = async (_req, res) => {
  const settings = await Setting.findAll({ where: { key: { [Op.in]: websiteKeys }, type: { [Op.ne]: 'secret' } }, order: [['key', 'ASC']] });
  return success(res, {...Object.fromEntries(Object.entries(defaults).map(([key,value])=>[key,{value,type:'text'}])),...Object.fromEntries(settings.map((item) => [item.key, { value: item.value, type: item.type }]))});
};

export const putSettings = async (req, res) => {
  const keys = new Set(websiteKeys);
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) throw new AppError('Cài đặt không hợp lệ.', 422);
  const updates = [];
  for (const [key, incoming] of Object.entries(req.body)) {
    if (!keys.has(key)) continue;
    const raw = typeof incoming === 'object' && incoming !== null ? incoming.value : incoming;
    const value=validateWebsiteValue(key,raw);
    updates.push({key,value,type:'text'});
  }
  const applied = [];
  const beforeMap = {};
  const afterMap = {};
  await sequelize.transaction(async transaction => {
    for (const item of updates) {
      const existing = await Setting.findOne({where:{key:item.key},transaction,lock:transaction.LOCK.UPDATE});
      if (existing?.type === 'secret') continue;
      beforeMap[item.key] = existing?.value ?? '';
      afterMap[item.key] = item.value;
      await Setting.upsert(item, { transaction });
      applied.push(item.key);
    }
  });
  const changes = buildFieldChanges(beforeMap, afterMap, applied);
  if (Object.keys(changes).length) {
    await audit(req, 'SETTINGS_UPDATED', 'Setting', null, {
      targetLabel: 'Cài đặt website',
      keys: Object.keys(changes),
      changes,
    });
  }
  return success(res, null, 'Đã cập nhật cài đặt website.');
};
