import { asyncHandler } from "../../utils.js";

import { getAuditLogs } from "./admin.controller.js";

export default function registerRoutes(router) {
router.get('/audit-logs', asyncHandler(getAuditLogs));
}
