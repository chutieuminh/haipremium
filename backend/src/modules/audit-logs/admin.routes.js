import { asyncHandler } from '../../common/http.js';
import { requirePermission } from '../../common/permissions.js';

import { getAuditLogs } from "./admin.controller.js";

export default function registerRoutes(router) {
router.get('/audit-logs', requirePermission('audit'), asyncHandler(getAuditLogs));
}
