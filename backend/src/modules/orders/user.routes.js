import { body } from 'express-validator';

import { validate } from "../../middleware.js";
import { asyncHandler } from '../../common/http.js';

import { cancelCustomerOrder, handlePostOrders, handleGetOrdersRequestsByRequestId, handleGetOrdersMyOrders, handleGetOrdersByOrderCode, handleGetOrdersByOrderCodeDeliveries } from "./user.controller.js";

export default function registerRoutes(router) {
router.post('/orders', [
  body('customerName').isString().trim().isLength({ min: 2, max: 120 }).withMessage('Họ tên không hợp lệ.'),
  body('customerEmail').isEmail().normalizeEmail().withMessage('Email không hợp lệ.'),
  body('customerPhone').isString().trim().isLength({ min: 8, max: 30 }).withMessage('Số điện thoại không hợp lệ.'),
  body('couponCode').optional({ checkFalsy: true }).isString().trim().isLength({max:60}),
  body('note').optional({nullable:true}).isString().isLength({max:5000}),
  body('requestId').isUUID(4),
  body('expectedPackageId').isInt({min:1}),
  body('expectedQuantity').isInt({min:1,max:99}),
  body('expectedUnitPrice').isFloat({min:0,max:9999999999.99}),
  body('expectedTotal').isFloat({min:0,max:9999999999.99}),
  body('renewalItemId').optional({nullable:true}).isInt({min:1,max:4294967295}),
], validate, asyncHandler(handlePostOrders));

router.get('/orders/requests/:requestId', asyncHandler(handleGetOrdersRequestsByRequestId));

router.get('/orders/my-orders', asyncHandler(handleGetOrdersMyOrders));

router.patch('/orders/:orderCode/cancel', asyncHandler(cancelCustomerOrder));
router.get('/orders/:orderCode', asyncHandler(handleGetOrdersByOrderCode));

router.get('/orders/:orderCode/deliveries', asyncHandler(handleGetOrdersByOrderCodeDeliveries));
}
