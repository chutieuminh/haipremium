import { keys, defaults } from '../../services/websiteSettings.js';
import { parseIntegrationSettings } from '../../services/integrationSettings.js';
import { Op } from 'sequelize';
import { Setting, StoreAnnouncement } from '../../models.js';
import { success } from '../../common/http.js';
import { getSystemControls } from '../../services/systemControls.js';

export const getPublicSettings = async (_req, res) => {
  const allowed = [
    ...keys,
    'maintenance_mode', 'maintenance_message', 'registration_locked', 'integration_google',
  ];
  const settings = await Setting.findAll({ where: { key: allowed, type: { [Op.ne]: 'secret' } } });
  const {google}=parseIntegrationSettings(settings.filter(item=>item.key==='integration_google'));
  const now = new Date();
  const attributes = ['id', 'title', 'message', 'type', 'status', 'startsAt', 'endsAt', 'buttonLabel', 'buttonUrl', 'displayFrequency'];
  const [currentAnnouncement, nextAnnouncement, controls] = await Promise.all([
    StoreAnnouncement.findOne({
      where: {
        status: 'published',
        [Op.and]: [
          { [Op.or]: [{ startsAt: null }, { startsAt: { [Op.lte]: now } }] },
          { [Op.or]: [{ endsAt: null }, { endsAt: { [Op.gt]: now } }] },
        ],
      },
      order: [['id', 'DESC']],
      attributes,
    }),
    StoreAnnouncement.findOne({
      where: {
        status: 'published',
        startsAt: { [Op.gt]: now },
        [Op.or]: [{ endsAt: null }, { endsAt: { [Op.gt]: now } }],
      },
      order: [['startsAt', 'ASC'], ['id', 'DESC']],
      attributes,
    }),
    getSystemControls(),
  ]);
  const announcements = [currentAnnouncement, nextAnnouncement].filter(Boolean);
  return success(res, {
    ...defaults,
    ...Object.fromEntries(settings.filter(item=>item.key!=='integration_google').map(item=>[item.key,item.value])),
    maintenance_mode: String(controls.maintenanceActive),
    maintenance_message: controls.maintenanceMessage,
    registration_locked: String(controls.registrationLocked),
    orders_enabled: String(controls.ordersEnabled),
    maintenance_starts_at: controls.maintenanceScheduleStart,
    maintenance_ends_at: controls.maintenanceScheduleEnd,
    google_login_enabled:String(google.login),
    google_registration_enabled:String(google.registration),
    announcements,
  });
};
