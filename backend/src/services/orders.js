import { randomUUID } from 'node:crypto';
import { Coupon, CouponUsage, Order, OrderItem, Product, ProductPackage } from '../models.js';
import { AppError } from '../common/http.js';
import { notifyOrder } from './notifications.js';
import { activateOrderItems } from './serviceActivation.js';

export const normalizeOrderStatus = status => ({
  pending_payment: 'pending', payment_review: 'pending', paid: 'processing', refunded: 'cancelled',
})[status] || status;
export function canTransition(from, to) {
  const current = normalizeOrderStatus(from);
  return current === to || (current === 'pending' && ['processing', 'cancelled'].includes(to)) ||
    (current === 'processing' && ['completed', 'cancelled'].includes(to));
}
export const newOrderCode = () => {
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()).replaceAll('-', '');
  return 'HP' + date + randomUUID().replaceAll('-', '').slice(0, 20).toUpperCase();
};
export async function lockOrder(id, transaction) {
  const order = await Order.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
  if (!order) throw new AppError('Không tìm thấy đơn hàng.', 404);
  return order;
}
export async function releaseCoupon(order, transaction) {
  if (!order.couponId) return;
  const coupon = await Coupon.findByPk(order.couponId, { transaction, lock: transaction.LOCK.UPDATE });
  const count = await CouponUsage.destroy({ where: { orderId: order.id }, transaction });
  if (coupon && count) {
    coupon.usedCount = Math.max(0, Number(coupon.usedCount || 0) - count);
    await coupon.save({ transaction });
  }
}
// Stock represents sellable units. It is reserved at order creation, released only on cancellation.
export async function transitionOrder(order, target, transaction, { allowCompletion = false, activation = {} } = {}) {
  const current = normalizeOrderStatus(order.orderStatus);
  if (!['pending', 'processing', 'completed', 'cancelled'].includes(target) || !canTransition(current, target))
    throw new AppError('Không thể chuyển trạng thái đơn hàng này.', 422);
  if (current === target) return order;
  if (target === 'completed' && !allowCompletion)
    throw new AppError('Hãy xác nhận bàn giao để hoàn thành đơn.', 422);
  const items = await OrderItem.findAll({ where: { orderId: order.id }, order: [['packageId', 'ASC']], transaction, ...(target === 'completed' && {include:[{model:ProductPackage,as:'package',paranoid:false}]}) });
  if (target === 'cancelled') {
    await releaseCoupon(order, transaction);
    order.telegramPending = false;
    order.telegramNextAttemptAt = null;
  }
  if (target === 'completed') {
    await activateOrderItems(order, items, transaction, activation);
    for (const item of items) await Product.increment('soldCount', { by: item.quantity, where: { id: item.productId }, transaction, paranoid: false });
    order.completedAt = new Date();
    order.telegramPending = false;
    order.telegramNextAttemptAt = null;
  }
  order.orderStatus = target;
  await order.save({ transaction });
  await notifyOrder(order,target,transaction);
  return order;
}
