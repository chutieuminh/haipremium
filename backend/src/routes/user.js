import express from 'express';
import { authenticate } from '../middleware.js';
import registerCartRoutes from "../modules/cart/user.routes.js";
import registerCouponsRoutes from "../modules/coupons/user.routes.js";
import registerOrdersRoutes from "../modules/orders/user.routes.js";
import registerSupportRequestsRoutes from "../modules/support-requests/user.routes.js";

const router=express.Router();
router.use(authenticate);
registerCartRoutes(router);
registerCouponsRoutes(router);
registerOrdersRoutes(router);
registerSupportRequestsRoutes(router);

export default router;
