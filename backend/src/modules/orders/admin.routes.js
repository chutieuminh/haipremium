import { body } from 'express-validator';

import { validate } from "../../middleware.js";
import { asyncHandler } from '../../common/http.js';

import { getOrders, postOrders, getOrdersById, putOrdersById, putOrdersByIdStatus, postOrdersByIdDeliver, deleteOrdersById } from "./admin.controller.js";

export default function registerRoutes(router) {
router.get('/orders', asyncHandler(getOrders));

router.post('/orders', [
  body('requestId').isUUID(4),
  body('userId').isInt({ min: 1 }),
  body('packageId').isInt({ min: 1 }),
  body('quantity').optional().isInt({ min: 1, max: 99 }),
  body('orderStatus').optional().isIn(['pending','processing']),
  body('discountAmount').optional().isFloat({ min: 0 }),
  body('customerName').optional({checkFalsy:true}).isString().trim().isLength({min:2,max:120}),
  body('customerEmail').optional({checkFalsy:true}).isEmail().normalizeEmail(),
  body('customerPhone').optional({checkFalsy:true}).isString().trim().isLength({min:8,max:30}),
], validate, asyncHandler(postOrders));

router.get('/orders/:id', asyncHandler(getOrdersById));

router.put('/orders/:id', [body('customerName').optional().isString().trim().isLength({min:2,max:120}), body('customerEmail').optional().isEmail().normalizeEmail(), body('customerPhone').optional().isString().trim().isLength({min:8,max:30}), body('note').optional({nullable:true}).isString().isLength({max:5000}), body('internalNote').optional({nullable:true}).isString().isLength({max:5000})], validate, asyncHandler(putOrdersById));

router.put('/orders/:id/status', [body('orderStatus').isIn(['pending','processing','completed','cancelled'])], validate, asyncHandler(putOrdersByIdStatus));

router.post('/orders/:id/deliver', asyncHandler(postOrdersByIdDeliver));

router.delete('/orders/:id', asyncHandler(deleteOrdersById));
}
