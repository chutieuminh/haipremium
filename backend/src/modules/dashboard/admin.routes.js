import { asyncHandler } from '../../common/http.js';
import { requirePermission } from '../../common/permissions.js';

import { getDashboard } from "./admin.controller.js";

export default function registerRoutes(router) {
router.get('/dashboard', requirePermission('dashboard'), asyncHandler(getDashboard));
}
