import { keys, defaults } from '../../services/websiteSettings.js';
import { parseIntegrationSettings } from '../../services/integrationSettings.js';
import { Op } from 'sequelize';
import { Setting } from '../../models.js';
import { success } from '../../common/http.js';

export const getPublicSettings = async (_req, res) => {
  const allowed = [
    ...keys,
    'maintenance_mode', 'maintenance_message', 'registration_locked', 'integration_google',
  ];
  const settings = await Setting.findAll({ where: { key: allowed, type: { [Op.ne]: 'secret' } } });
  const {google}=parseIntegrationSettings(settings.filter(item=>item.key==='integration_google'));
  return success(res, {...defaults,...Object.fromEntries(settings.filter(item=>item.key!=='integration_google').map(item=>[item.key,item.value])),google_login_enabled:String(google.login),google_registration_enabled:String(google.registration)});
};
