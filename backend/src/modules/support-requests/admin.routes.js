import { asyncHandler } from '../../common/http.js';

import { getSupportRequests, putSupportRequestsById } from "./admin.controller.js";

export default function registerRoutes(router) {
router.get('/support-requests', asyncHandler(getSupportRequests));

router.put('/support-requests/:id', asyncHandler(putSupportRequestsById));
}
