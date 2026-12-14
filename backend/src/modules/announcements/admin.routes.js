import { asyncHandler } from '../../common/http.js';
import { requirePermission } from '../../common/permissions.js';
import { createAnnouncement, deleteAnnouncement, getAnnouncements, updateAnnouncement } from './admin.controller.js';

export default function registerRoutes(router) {
  router.get('/announcements', requirePermission('settings'), asyncHandler(getAnnouncements));
  router.post('/announcements', requirePermission('settings'), asyncHandler(createAnnouncement));
  router.put('/announcements/:id', requirePermission('settings'), asyncHandler(updateAnnouncement));
  router.delete('/announcements/:id', requirePermission('settings'), asyncHandler(deleteAnnouncement));
}
