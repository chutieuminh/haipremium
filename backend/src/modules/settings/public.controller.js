import { Op } from 'sequelize';
import { Setting } from '../../models.js';
import { success } from '../../common/http.js';

export const getPublicSettings = async (_req, res) => {
  const allowed = ['site_name', 'slogan', 'support_email', 'hotline', 'telegram_url', 'zalo_url', 'warranty_policy', 'terms'];
  const settings = await Setting.findAll({ where: { key: allowed, type: { [Op.ne]: 'secret' } } });
  return success(res, Object.fromEntries(settings.map((item) => [item.key, item.value])));
};
