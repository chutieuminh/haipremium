import { body } from 'express-validator';

import { validate } from "../../middleware.js";
import { asyncHandler } from '../../common/http.js';
import { isValidPhoneNumber, normalizeEmailAddress, normalizePhoneNumber } from '../../services/validation.js';

import { getOrders, postOrders, getOrdersById, putOrdersById, putOrdersByIdStatus, postOrdersByIdDeliver, postOrdersByIdRetryTelegram, deleteOrdersById } from "./admin.controller.js";

export default function registerRoutes(router) {
router.get('/orders', asyncHandler(getOrders));

router.post('/orders', [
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

router.get('/orders/:id', asyncHandler(getOrdersById));

router.put('/orders/:id', [
  body('customerName').optional({ values: 'falsy' }).isString().trim().isLength({ min: 2, max: 120 }),
  body('customerEmail').optional({ values: 'falsy' }).isString().trim().isLength({ max: 190 }).isEmail().customSanitizer(normalizeEmailAddress),
  body('customerPhone').optional({ values: 'falsy' }).isString().trim().custom((value) => isValidPhoneNumber(value)).customSanitizer(normalizePhoneNumber),
  body('note').optional({ nullable: true }).isString().isLength({ max: 5000 }),
  body('internalNote').optional({ nullable: true }).isString().isLength({ max: 5000 }),
], validate, asyncHandler(putOrdersById));

router.put('/orders/:id/status', [
  body('orderStatus').isIn(['pending','processing','completed','cancelled']),
  body('internalNote').optional({ nullable: true }).isString().isLength({ max: 5000 }),
], validate, asyncHandler(putOrdersByIdStatus));

router.post('/orders/:id/deliver', asyncHandler(postOrdersByIdDeliver));

router.post('/orders/:id/retry-telegram', asyncHandler(postOrdersByIdRetryTelegram));

router.delete('/orders/:id', asyncHandler(deleteOrdersById));
}
