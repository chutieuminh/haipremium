import { body } from 'express-validator';

import { validate } from "../../middleware.js";
import { asyncHandler } from '../../common/http.js';

import { handlePostCouponsValidate } from "./user.controller.js";

export default function registerRoutes(router) {
router.post('/coupons/validate', [
  body('code').trim().notEmpty().withMessage('Vui lòng nhập mã giảm giá.'),
  body('subtotal').isFloat({ min: 0 }).withMessage('Giá trị đơn hàng không hợp lệ.'),
], validate, asyncHandler(handlePostCouponsValidate));
}
