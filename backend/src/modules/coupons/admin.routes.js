import { body } from 'express-validator';

import { validate } from "../../middleware.js";
import { asyncHandler } from '../../common/http.js';
import { requirePermission } from '../../common/permissions.js';

import { getCoupons, postCoupons, putCouponsById, deleteCouponsById } from "./admin.controller.js";

export default function registerRoutes(router) {
router.get('/coupons', requirePermission('coupons'), asyncHandler(getCoupons));

router.post('/coupons', requirePermission('coupons'), [body('code').trim().notEmpty(), body('discountType').isIn(['PERCENTAGE', 'FIXED_AMOUNT']), body('discountValue').isFloat({ min: 0 })], validate, asyncHandler(postCoupons));

router.put('/coupons/:id', requirePermission('coupons'), asyncHandler(putCouponsById));

router.delete('/coupons/:id', requirePermission('coupons'), asyncHandler(deleteCouponsById));
}
