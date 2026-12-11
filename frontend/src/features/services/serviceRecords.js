const DAY = 86400000;
const VN_OFFSET = 7 * 3600000;
const formatter = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

export const formatServiceDate = date => date && Number.isFinite(new Date(date).getTime()) ? formatter.format(new Date(date)) : '—';
export const calendarDaysBetween = (from, to) =>
  Math.floor((new Date(to).getTime() + VN_OFFSET) / DAY) - Math.floor((new Date(from).getTime() + VN_OFFSET) / DAY);

import { addServiceDuration, serviceDuration } from './serviceTerms.js';
export { addServiceDuration, parseDuration } from './serviceTerms.js';

export function estimateDurationDays(item, catalogPkg, start = new Date()) {
  const end = addServiceDuration(start, serviceDuration(item, catalogPkg));
  return end ? calendarDaysBetween(start, end) : null;
}

export function remainingTimeLabel(ms) {
  if (ms == null || !Number.isFinite(ms)) return 'Chưa xác định hạn';
  if (ms <= 0) return 'Đã hết hạn';
  const minutes = Math.floor(ms / 60000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  if (days) return `Còn ${days} ngày${hours ? ` ${hours} giờ` : ''}${mins ? ` ${mins} phút` : ''}`;
  if (hours) return `Còn ${hours} giờ${mins ? ` ${mins} phút` : ''}`;
  if (mins) return `Còn ${mins} phút`;
  return 'Còn dưới 1 phút';
}

/**
 * Builds structured customer service records from real orders + live catalog products.
 */
export function buildUserServices(orders = [], catalogProducts = [], now = Date.now(), warningDays = 7) {
  now = new Date(now).getTime();
  const services = [];
  const renewed = new Set(orders.filter(o => o.orderStatus === 'completed' && o.renewalItemId).map(o => Number(o.renewalItemId)));

  orders.forEach((order) => {
    if (['cancelled', 'refunded'].includes(order.orderStatus)) return;
    (order.items || []).forEach((item) => {
      if (renewed.has(Number(item.id))) return;
      const catalogProduct = catalogProducts.find((p) =>
        Number(p.id) === Number(item.productId || item.product?.id)
        || (item.product?.slug && p.slug === item.product.slug),
      ) || item.product || null;

      const catalogPkg = catalogProduct?.packages?.find((pkg) =>
        String(pkg.id) === String(item.packageId || item.package?.id),
      ) || item.package || null;

      const completed = order.orderStatus === 'completed';
      const activation = completed ? (item.activatedAt || order.completedAt) : null;
      const startDate = activation && Number.isFinite(new Date(activation).getTime()) ? new Date(activation) : null;
      const officialExpiry = item.expiresAt && new Date(item.expiresAt);
      const endDate = completed && officialExpiry && Number.isFinite(officialExpiry.getTime()) ? officialExpiry : addServiceDuration(startDate, serviceDuration(item, catalogPkg));
      const durationDays = endDate && startDate ? calendarDaysBetween(startDate, endDate) : null;
      const remainingMs = endDate ? Math.max(0, endDate.getTime() - now) : null;
      const daysLeft = remainingMs == null ? null : Math.floor(remainingMs / DAY);
      const expired = endDate && now >= endDate.getTime();
      const remainingPct = endDate ? Math.max(0, Math.min(100, (endDate.getTime() - now) / Math.max(1, endDate.getTime() - (startDate?.getTime() ?? endDate.getTime())) * 100)) : 0;

      const warrantyMode = item.warrantyModeSnapshot ?? item.package?.warrantyMode ?? catalogPkg?.warrantyMode ?? (/bảo hành\s+trọn\s+(gói|thời hạn)/i.test(item.packageName || '') ? 'full' : undefined);
      const fixedWarranty = item.warrantyDaysSnapshot ?? item.package?.warrantyDays ?? catalogPkg?.warrantyDays;
      const warrantyDays = warrantyMode === 'none' ? 0 : warrantyMode === 'full' ? durationDays : fixedWarranty == null ? null : Number(fixedWarranty);
      const officialWarranty = item.warrantyExpiresAt && new Date(item.warrantyExpiresAt);
      const warrantyEndDate = item.activatedAt ? (officialWarranty && Number.isFinite(officialWarranty.getTime()) ? officialWarranty : null) : warrantyMode === 'full' ? endDate : warrantyDays > 0 ? addServiceDuration(startDate, { amount: warrantyDays, unit: 'day' }) : null;
      const warrantyRemainingMs = warrantyEndDate ? Math.max(0, warrantyEndDate.getTime() - now) : null;
      const warrantyDaysLeft = warrantyRemainingMs == null ? null : Math.floor(warrantyRemainingMs / DAY);
      const warrantyActive = Boolean(warrantyEndDate && now < warrantyEndDate.getTime());

      let state = 'pending';
      let stateLabel = 'Chờ kích hoạt';
      if (completed) {
        if (expired) {
          state = 'expired';
          stateLabel = 'Đã hết hạn';
        } else if (remainingMs != null && remainingMs <= warningDays * DAY) {
          state = 'expiring';
          stateLabel = calendarDaysBetween(now, endDate) === 0 ? 'Hết hạn hôm nay' : 'Sắp hết hạn';
        } else {
          state = 'active';
          stateLabel = endDate ? 'Đang hoạt động' : 'Đã kích hoạt';
        }
      } else if (['confirmed', 'processing', 'paid'].includes(order.orderStatus)) {
        stateLabel = 'Đang kích hoạt';
      }

      services.push({
        key: `${order.id}-${item.id}`,
        orderId: order.id,
        orderCode: order.orderCode,
        orderStatus: order.orderStatus,
        order,
        itemId: item.id,
        productId: catalogProduct?.id || item.productId,
        productSlug: catalogProduct?.slug || item.product?.slug || '',
        productName: item.productName || catalogProduct?.name || 'Dịch vụ số',
        logo: catalogProduct?.logo || item.product?.logo || '/assets/brand-icon.svg',
        packageId: item.packageId || catalogPkg?.id,
        packageName: item.packageName || catalogPkg?.name || catalogPkg?.label || 'Gói tiêu chuẩn',
        accountType: item.accountType || catalogPkg?.accountType || 'Tài khoản bản quyền',
        quantity: Number(item.quantity || 1),
        unitPrice: Number(item.unitPrice || item.lineTotal || 0),
        durationDays,
        warrantyMode,
        warrantyDays,
        warrantyEndDate,
        warrantyDaysLeft,
        warrantyRemainingMs,
        warrantyActive,
        startDate,
        endDate,
        expiryEstimated: Boolean(endDate && !officialExpiry),
        daysLeft,
        remainingMs,
        remainingPct,
        state,
        stateLabel,
        catalogProduct,
        catalogPkg,
      });
    });
  });

  const priority = { expiring: 0, expired: 1, active: 2, pending: 3 };
  return services.sort((a, b) => {
    const diff = (priority[a.state] ?? 9) - (priority[b.state] ?? 9);
    if (diff !== 0) return diff;
    return (b.startDate?.getTime() ?? new Date(b.order.createdAt || 0).getTime()) - (a.startDate?.getTime() ?? new Date(a.order.createdAt || 0).getTime());
  });
}
