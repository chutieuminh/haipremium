import { asyncHandler } from '../../common/http.js';

import { getDashboard } from "./admin.controller.js";

export default function registerRoutes(router) {
router.get('/dashboard', asyncHandler(getDashboard));
}
