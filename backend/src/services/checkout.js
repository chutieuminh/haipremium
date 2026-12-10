import { createHash } from 'node:crypto';
import { AppError } from '../common/http.js';
export const requestOrderCode = (userId, key, prefix = 'HPQ') => prefix + createHash('sha256').update(String(userId) + ':' + String(key).toLowerCase()).digest('hex').slice(0, 32).toUpperCase();
export const moneyCents = value => Math.round(Number(value) * 100);
export function assertCheckoutSnapshot(item, price, discount, body) {
  if (String(item.packageId) !== String(body.expectedPackageId) || Number(item.quantity) !== Number(body.expectedQuantity) ||
      moneyCents(price) !== moneyCents(body.expectedUnitPrice) ||
      moneyCents(Number(price) * Number(item.quantity) - Number(discount)) !== moneyCents(body.expectedTotal))
    throw new AppError('Lựa chọn hoặc giá đã thay đổi. Vui lòng xem lại đơn hàng trước khi xác nhận.', 409);
}
export function assertReplay(order, body) {
  const item = order.items?.[0];
  if (!item || Number(order.renewalItemId || 0) !== Number(body.renewalItemId || 0) ||
      String(item.packageId) !== String(body.expectedPackageId) || Number(item.quantity) !== Number(body.expectedQuantity) ||
      moneyCents(item.unitPrice) !== moneyCents(body.expectedUnitPrice) || moneyCents(order.total) !== moneyCents(body.expectedTotal))
    throw new AppError('Mã yêu cầu này đã được sử dụng cho một đơn hàng khác.', 409);
}
