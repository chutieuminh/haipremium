import { Op } from 'sequelize';
import { Coupon, CouponUsage } from '../models.js';
import { AppError } from '../common/http.js';

export function validateCouponFields(data) {
  for (const key of ['startDate','endDate']) {
    if (data[key] === '') data[key] = null;
    if (typeof data[key] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data[key])) data[key] += key === 'endDate' ? 'T23:59:59.999+07:00' : 'T00:00:00+07:00';
  }
  for (const key of ['maximumDiscount', 'usageLimit']) {
    if (data[key] === '') data[key] = null;
  }
  if (data.discountType === 'FIXED_AMOUNT') {
    data.maximumDiscount = null;
  }
  const numeric = ['discountValue', 'minimumOrderValue', 'maximumDiscount', 'usageLimit', 'usageLimitPerUser'];
  for (const key of numeric) {
    if (data[key] === undefined) continue;
    if (data[key] == null && ['maximumDiscount','usageLimit'].includes(key)) continue;
    if (data[key] == null || data[key] === '') throw new AppError('Giá trị mã giảm giá không hợp lệ: ' + key, 422);
    const n = Number(data[key]);
    if (!Number.isFinite(n) || n < 0 || (key.startsWith('usageLimit') ? (!Number.isInteger(n) || n > 4294967295) : (n > 9999999999.99 || Math.abs(n - Math.round(n*100)/100) > 0.000001)))
      throw new AppError('Giá trị mã giảm giá không hợp lệ: ' + key, 422);
  }
  if (!['PERCENTAGE','FIXED_AMOUNT'].includes(data.discountType) || data.discountValue == null || Number(data.discountValue) <= 0 ||
      (data.discountType === 'PERCENTAGE' && Number(data.discountValue) > 100))
    throw new AppError('Mức giảm giá không hợp lệ.', 422);
  if (data.usageLimitPerUser != null && Number(data.usageLimitPerUser) < 1)
    throw new AppError('Lượt sử dụng trên mỗi khách phải ít nhất là 1.', 422);
  const start = data.startDate ? new Date(data.startDate) : null;
  const end = data.endDate ? new Date(data.endDate) : null;
  if ((start && !Number.isFinite(start.getTime())) || (end && !Number.isFinite(end.getTime())) || (start && end && start > end))
    throw new AppError('Thời gian áp dụng mã không hợp lệ.', 422);
}
export async function findValidCoupon(code, subtotal, userId, transaction) {
  if (!code) return null;
  const now = new Date();
  const options = { where: { code: String(code).trim().toUpperCase(), isActive: true,
    [Op.and]: [{ [Op.or]: [{ startDate: null }, { startDate: { [Op.lte]: now } }] },
      { [Op.or]: [{ endDate: null }, { endDate: { [Op.gte]: now } }] }] } };
  if (transaction) Object.assign(options, { transaction, lock: transaction.LOCK.UPDATE });
  const coupon = await Coupon.findOne(options);
  if (!coupon) throw new AppError('Mã giảm giá không hợp lệ hoặc đã hết hạn.', 422);
  if (Number(subtotal) < Number(coupon.minimumOrderValue || 0)) throw new AppError('Đơn hàng chưa đạt giá trị tối thiểu.', 422);
  if (Number(coupon.usageLimit) > 0 && coupon.usedCount >= coupon.usageLimit) throw new AppError('Mã giảm giá đã hết lượt sử dụng.', 422);
  const where = { couponId: coupon.id, userId };
  const userUsage = transaction
    ? (await CouponUsage.findAll({ where, attributes: ['id'], transaction, lock: transaction.LOCK.UPDATE })).length
    : await CouponUsage.count({ where });
  if (userUsage >= Number(coupon.usageLimitPerUser || 1)) throw new AppError('Bạn đã sử dụng hết lượt của mã giảm giá này.', 422);
  return coupon;
}
