import { getAdminTotp, setupAdminTotp, enableAdminTotp, disableAdminTotp } from '../auth/adminTotp.js';
import rateLimit from 'express-rate-limit';
import { asyncHandler } from '../../common/http.js';
import { getSystemHealth, getBackups, createBackup, downloadBackup, decryptStoredBackup, deleteBackup, getIntegrations, testIntegration, updateIntegration, sendIntegrationTest, retryTelegramOrder } from '../system/admin.controller.js';
import { requireSuperAdmin } from '../../common/permissions.js';
import {
  deleteAdminsById,
  getAdmins,
  getAllAdminSessions,
  getEmergencyControls,
  postAdmins,
  putAdminsById,
  putEmergencyControls,
  revokeAllSubAdminSessions,
  revokeSingleAdminSessions,
} from './admin.controller.js';

const sensitiveLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  keyGenerator: req => String(req.user.id),
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Quá nhiều lần xác nhận thất bại. Vui lòng thử lại sau 15 phút.', errors: [] },
});

export default function registerRoutes(router) {
  router.get('/admins/sessions', requireSuperAdmin, asyncHandler(getAllAdminSessions));
  router.post('/admins/sessions/revoke-all', requireSuperAdmin, sensitiveLimiter, asyncHandler(revokeAllSubAdminSessions));
  router.get('/admins', requireSuperAdmin, asyncHandler(getAdmins));
  router.post('/admins', requireSuperAdmin, sensitiveLimiter, asyncHandler(postAdmins));
  router.put('/admins/:id', requireSuperAdmin, sensitiveLimiter, asyncHandler(putAdminsById));
  router.post('/admins/:id/revoke-sessions', requireSuperAdmin, sensitiveLimiter, asyncHandler(revokeSingleAdminSessions));
  router.delete('/admins/:id', requireSuperAdmin, sensitiveLimiter, asyncHandler(deleteAdminsById));
  router.get('/emergency', requireSuperAdmin, asyncHandler(getEmergencyControls));
  router.put('/emergency', requireSuperAdmin, sensitiveLimiter, asyncHandler(putEmergencyControls));
  router.get('/security/2fa', asyncHandler(getAdminTotp));
  router.post('/security/2fa/setup', sensitiveLimiter, asyncHandler(setupAdminTotp));
  router.post('/security/2fa/enable', sensitiveLimiter, asyncHandler(enableAdminTotp));
  router.post('/security/2fa/disable', sensitiveLimiter, asyncHandler(disableAdminTotp));
  router.get('/system/health', requireSuperAdmin, asyncHandler(getSystemHealth));
  router.get('/system/backups', requireSuperAdmin, asyncHandler(getBackups));
  router.post('/system/backups', requireSuperAdmin, sensitiveLimiter, asyncHandler(createBackup));
  router.post('/system/backups/:filename/download', requireSuperAdmin, sensitiveLimiter, asyncHandler(downloadBackup));
  router.post('/system/backups/:filename/decrypt', requireSuperAdmin, sensitiveLimiter, asyncHandler(decryptStoredBackup));
  router.delete('/system/backups/:filename', requireSuperAdmin, sensitiveLimiter, asyncHandler(deleteBackup));
  router.get('/system/integrations', requireSuperAdmin, asyncHandler(getIntegrations));
  router.put('/system/integrations/:provider', requireSuperAdmin, sensitiveLimiter, asyncHandler(updateIntegration));
  router.post('/system/integrations/telegram/send-test', requireSuperAdmin, rateLimit({windowMs:60000,limit:3,keyGenerator:req=>String(req.user.id)}), sensitiveLimiter, asyncHandler(sendIntegrationTest));
  router.post('/system/integrations/telegram/retry/:id', requireSuperAdmin, sensitiveLimiter, asyncHandler(retryTelegramOrder));
  router.post('/system/integrations/:provider/test', requireSuperAdmin, sensitiveLimiter, asyncHandler(testIntegration));
}
