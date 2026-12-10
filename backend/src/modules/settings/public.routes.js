import { asyncHandler } from '../../common/http.js';
import { getPublicSettings } from './public.controller.js';

export default function registerPublicSettingsRoutes(router) {
  router.get('/settings/public', asyncHandler(getPublicSettings));
}
