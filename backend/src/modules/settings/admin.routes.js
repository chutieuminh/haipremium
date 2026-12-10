import { asyncHandler } from '../../common/http.js';

import { getSettings, putSettings } from "./admin.controller.js";

export default function registerRoutes(router) {
router.get('/settings', asyncHandler(getSettings));

router.put('/settings', asyncHandler(putSettings));
}
