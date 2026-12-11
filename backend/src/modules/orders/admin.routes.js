import { body } from 'express-validator';

import { validate } from "../../middleware.js";
import { AppError, asyncHandler } from '../../common/http.js';
import { hasAdminPermission, requirePermission } from '../../common/permissions.js';
import { isValidPhoneNumber, normalizeEmailAddress, normalizePhoneNumber } from '../../services/validation.js';

import { getOrders, postOrders, getOrdersById, putOrdersById, putOrdersByIdStatus, postOrdersByIdDeliver, postOrdersByIdRetryTelegram, deleteOrdersById } from "./admin.controller.js";

const requireOrderUpdatePermission = (req, _res, next) => {
  const keys = Object.keys(req.body || {}).filter((key) => req.body[key] !== undefined);
  const hasCost = keys.some(key => key === 'extraCost' || key === 'unitCostSnapshot');
  if (hasCost && !hasAdminPermission(req.user, 'finance')) return next(new AppError('Bạn chưa có quyền cập nhật giá vốn và chi phí.', 403));
  if (hasAdminPermission(req.user, 'orders')) return next();
  const serviceOnly = keys.length > 0 && keys.every((key) => key === 'serviceDates');
  if (serviceOnly && hasAdminPermission(req.user, 'services')) return next();
  const financeOnly = keys.length > 0 && keys.every((key) => key === 'extraCost' || key === 'unitCostSnapshot');
  if (financeOnly && hasAdminPermission(req.user, 'finance')) return next();
  return next(new AppError('Tài khoản quản trị của bạn chưa được cấp quyền cập nhật đơn hàng này.', 403));
};

export default function registerRoutes(router) {
router.get('/orders', requirePermission('orders'), asyncHandler(getOrders));

router.post('/orders', requirePermission('orders'), [
  body('requestId').isUUID(4),
  body('userId').isInt({ min: 1 }),
  body('packageId').isInt({ min: 1 }),
  body('quantity').optional().isInt({ min: 1, max: 99 }),
  body('orderStatus').optional().isIn(['pending','processing']),
  body('discountAmount').optional().isFloat({ min: 0 }),
  body('customerName').optional({ values: 'falsy' }).isString().trim().isLength({ min: 2, max: 120 }),
  body('customerEmail').optional({ values: 'falsy' }).isString().trim().isLength({ max: 190 }).isEmail().customSanitizer(normalizeEmailAddress),
  body('customerPhone').optional({ values: 'falsy' }).isString().trim().custom((value) => isValidPhoneNumber(value)).customSanitizer(normalizePhoneNumber),
  body('note').optional({ nullable: true }).isString().isLength({ max: 5000 }),
  body('internalNote').optional({ nullable: true }).isString().isLength({ max: 5000 }),
], validate, asyncHandler(postOrders));

router.get('/orders/:id', requirePermission('orders'), asyncHandler(getOrdersById));

router.put('/orders/:id', requireOrderUpdatePermission, [
  body('customerName').optional({ values: 'falsy' }).isString().trim().isLength({ min: 2, max: 120 }),
  body('customerEmail').optional({ values: 'falsy' }).isString().trim().isLength({ max: 190 }).isEmail().customSanitizer(normalizeEmailAddress),
  body('customerPhone').optional({ values: 'falsy' }).isString().trim().custom((value) => isValidPhoneNumber(value)).customSanitizer(normalizePhoneNumber),
  body('note').optional({ nullable: true }).isString().isLength({ max: 5000 }),
  body('internalNote').optional({ nullable: true }).isString().isLength({ max: 5000 }),
], validate, asyncHandler(putOrdersById));

router.put('/orders/:id/status', requirePermission('orders'), [
  body('orderStatus').isIn(['pending','processing','completed','cancelled']),
  body('internalNote').optional({ nullable: true }).isString().isLength({ max: 5000 }),
], validate, asyncHandler(putOrdersByIdStatus));

router.post('/orders/:id/deliver', requirePermission('orders'), asyncHandler(postOrdersByIdDeliver));

router.post('/orders/:id/retry-telegram', requirePermission('orders'), asyncHandler(postOrdersByIdRetryTelegram));

router.delete('/orders/:id', requirePermission('orders'), asyncHandler(deleteOrdersById));
}
