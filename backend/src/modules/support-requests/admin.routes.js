import { asyncHandler } from '../../common/http.js';
import { requirePermission } from '../../common/permissions.js';

import { getSupportRequests, putSupportRequestsById } from "./admin.controller.js";

export default function registerRoutes(router) {
router.get('/support-requests', requirePermission('support'), asyncHandler(getSupportRequests));

router.put('/support-requests/:id', requirePermission('support'), asyncHandler(putSupportRequestsById));
}
