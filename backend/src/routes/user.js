import express from 'express';
import { authenticate } from '../middleware.js';
import { AppError, asyncHandler } from '../common/http.js';
import { getSystemControls } from '../services/systemControls.js';
import registerCartRoutes from "../modules/cart/user.routes.js";
import registerCouponsRoutes from "../modules/coupons/user.routes.js";
import registerOrdersRoutes from "../modules/orders/user.routes.js";
import registerSupportRequestsRoutes from "../modules/support-requests/user.routes.js";

const enforceMaintenanceForCustomers = asyncHandler(async (req, _res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.user?.role === 'admin') {
    return next();
  }
  const controls = await getSystemControls();
  if (controls.maintenanceMode) {
    throw new AppError(controls.maintenanceMessage, 503);
  }
  return next();
});

const router = express.Router();
router.use(authenticate, enforceMaintenanceForCustomers);
registerCartRoutes(router);
registerCouponsRoutes(router);
registerOrdersRoutes(router);
registerSupportRequestsRoutes(router);

export default router;
