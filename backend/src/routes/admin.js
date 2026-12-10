import express from 'express';
import { authenticate, requireAdmin } from '../middleware.js';
import registerDashboardRoutes from "../modules/dashboard/admin.routes.js";
import registerProductsRoutes from "../modules/products/admin.routes.js";
import registerPackagesRoutes from "../modules/packages/admin.routes.js";
import registerOrdersRoutes from "../modules/orders/admin.routes.js";
import registerUsersRoutes from "../modules/users/admin.routes.js";
import registerCouponsRoutes from "../modules/coupons/admin.routes.js";
import registerSupportRequestsRoutes from "../modules/support-requests/admin.routes.js";
import registerSettingsRoutes from "../modules/settings/admin.routes.js";
import registerAuditLogsRoutes from "../modules/audit-logs/admin.routes.js";

const router = express.Router();
router.use(authenticate, requireAdmin);
registerDashboardRoutes(router);
registerProductsRoutes(router);
registerPackagesRoutes(router);
registerOrdersRoutes(router);
registerUsersRoutes(router);
registerCouponsRoutes(router);
registerSupportRequestsRoutes(router);
registerSettingsRoutes(router);
registerAuditLogsRoutes(router);

export default router;
