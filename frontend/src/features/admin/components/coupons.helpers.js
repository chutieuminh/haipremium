import { formatCurrency } from "../../catalog/productData";
import { createMicroTiltHandlers } from "../../../shared/utils/tactile3d";

export const kpiTilt = createMicroTiltHandlers(2.4);

export function isExpiredCoupon(item) {
  if (!item?.endDate) return false;
  const end = new Date(item.endDate);
  if (Number.isNaN(end.getTime())) return false;
  return end.getTime() < Date.now();
}

export function formatCouponDate(value) {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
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
