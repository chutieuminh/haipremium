import { AppError, success } from '../../common/http.js';
import { calculateCoupon } from '../../common/pricing.js';

import { findValidCoupon } from "../../services/coupons.js";

import { serializeCart, getCart } from "../user-shared.js";

export const handlePostCouponsValidate = async (req, res) => {
  const cart = await getCart(req.user.id);
  const items = serializeCart(cart);
  if (!items.length) throw new AppError('Chưa chọn sản phẩm.', 422);
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const coupon = await findValidCoupon(req.body.code, subtotal, req.user.id);
  const discountAmount = calculateCoupon(coupon, subtotal);
  return success(res, { coupon: { code: coupon.code }, discountAmount, total: subtotal - discountAmount }, 'Áp dụng mã giảm giá thành công.');
};
