import express from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config.js';
import { authenticate, requireAdmin } from '../middleware.js';
import { parsePositiveId } from '../services/validation.js';
import registerDashboardRoutes from "../modules/dashboard/admin.routes.js";
import registerProductsRoutes from "../modules/products/admin.routes.js";
import registerPackagesRoutes from "../modules/packages/admin.routes.js";
import registerOrdersRoutes from "../modules/orders/admin.routes.js";
import registerUsersRoutes from "../modules/users/admin.routes.js";
import registerCouponsRoutes from "../modules/coupons/admin.routes.js";
import registerSupportRequestsRoutes from "../modules/support-requests/admin.routes.js";
import registerSettingsRoutes from "../modules/settings/admin.routes.js";
import registerAuditLogsRoutes from "../modules/audit-logs/admin.routes.js";

import registerOperations from "../modules/operations/admin.routes.js";
import registerAdminsRoutes from "../modules/admins/admin.routes.js";

const adminLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.nodeEnv === 'production' ? 300 : 2000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Bạn thao tác quản trị quá nhanh. Vui lòng thử lại sau ít phút.', errors: [] },
});

const router = express.Router();
router.use(adminLimiter, authenticate, requireAdmin);
router.param('id', (req, _res, next, value) => {
  try {
    req.params.id = String(parsePositiveId(value, 'Mã bản ghi'));
    next();
  } catch (error) {
    next(error);
  }
});
registerDashboardRoutes(router);
registerProductsRoutes(router);
registerPackagesRoutes(router);
registerOrdersRoutes(router);
registerUsersRoutes(router);
registerCouponsRoutes(router);
registerSupportRequestsRoutes(router);
registerSettingsRoutes(router);
registerAuditLogsRoutes(router);
registerOperations(router);
registerAdminsRoutes(router);

export default router;
