import { formatCurrency } from "../../catalog/productData";

export { couponStatus } from './couponStatus.js';

export function getCouponBadgeClass(statusKey) {
  if (statusKey === 'active') return 'status-badge status-badge--completed';
  if (statusKey === 'scheduled') return 'status-badge status-badge--pending';
  return 'status-badge status-badge--cancelled';
}

export function formatCouponDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });
}

export function formatCouponRange(item) {
  if (!item.startDate && !item.endDate) return 'Không giới hạn thời gian';
  if (item.startDate && item.endDate) return `${formatCouponDate(item.startDate)} – ${formatCouponDate(item.endDate)}`;
  if (item.startDate) return `Từ ${formatCouponDate(item.startDate)}`;
  return `Đến ${formatCouponDate(item.endDate)}`;
}

export function formatDiscountValue(item) {
  return item.discountType === 'PERCENTAGE'
    ? `${item.discountValue || 0}%`
    : formatCurrency(item.discountValue || 0);
}
