import { createMicroTiltHandlers } from "../../../shared/utils/tactile3d";

export const kpiTilt = createMicroTiltHandlers(2.4);

export const STATUS_LABELS_VI = {
  pending: 'Chờ xác nhận',
  processing: 'Đang xử lý',
  completed: 'Hoàn thành',
  cancelled: 'Đã hủy',
};

export function normalizeStatusGroup(status) {
  if (status === 'completed') return 'completed';
  if (status === 'cancelled' || status === 'refunded') return 'cancelled';
  if (status === 'pending' || status === 'pending_payment' || status === 'payment_review') return 'pending';
  return 'processing';
}

export function getOrderBadgeClass(status) {
  return `status-badge status-badge--${normalizeStatusGroup(status)}`;
}

export function formatDateParts(dateStr) {
  if (!dateStr) return { date: '-', time: '' };
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return { date: '-', time: '' };
  return {
    date: date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }),
    time: date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
  };
}

export function summarizeItems(items) {
  if (!Array.isArray(items) || items.length === 0) return 'Chưa có chi tiết gói';
  const first = items[0];
  const primary = [first.productName, first.packageName].filter(Boolean).join(' · ');
  const qty = Number(first.quantity || 1) > 1 ? ` ×${first.quantity}` : '';
  const extra = items.length > 1 ? ` (+${items.length - 1} gói)` : '';
  return `${primary || 'Sản phẩm'}${qty}${extra}`;
}
