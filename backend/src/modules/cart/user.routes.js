import { body } from 'express-validator';

import { validate } from "../../middleware.js";
import { asyncHandler } from '../../common/http.js';

import { handleGetCart, handlePostCartItems, handlePutCartItemsById, handleDeleteCartItemsById, handleDeleteCart } from "./user.controller.js";

export default function registerRoutes(router) {
router.get('/cart', asyncHandler(handleGetCart));

router.post('/cart/items', [
  body('packageId').isInt({ min: 1 }).withMessage('Gói sản phẩm không hợp lệ.'),
  body('quantity').optional().isInt({ min: 1, max: 99 }).withMessage('Số lượng không hợp lệ.'),
], validate, asyncHandler(handlePostCartItems));

router.put('/cart/items/:id', [body('quantity').isInt({ min: 1, max: 99 })], validate, asyncHandler(handlePutCartItemsById));

router.delete('/cart/items/:id', asyncHandler(handleDeleteCartItemsById));

router.delete('/cart', asyncHandler(handleDeleteCart));
}
