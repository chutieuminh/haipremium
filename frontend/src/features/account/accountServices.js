/**
 * Estimates package duration in days from warrantyDays or package duration/name text.
 */
export function estimateDurationDays(item, catalogPkg) {
  const warranty = Number(catalogPkg?.warrantyDays || item?.package?.warrantyDays || 0);
  const text = `${catalogPkg?.duration || ''} ${item?.package?.duration || ''} ${item?.packageName || ''}`.toLocaleLowerCase('vi');

  const yearMatch = text.match(/(\d+)\s*(năm|nam|y\b)/);
  if (yearMatch) return Number(yearMatch[1]) * 365;

  const monthMatch = text.match(/(\d+)\s*(tháng|thang|t\b|m\b)/);
  if (monthMatch) return Number(monthMatch[1]) * 30;

  const dayMatch = text.match(/(\d+)\s*(ngày|ngay|d\b)/);
  if (dayMatch) return Number(dayMatch[1]);

  if (warranty > 0) return warranty;
  return 30;
}

/**
 * Builds structured customer service records from real orders + live catalog products.
 */
export function buildUserServices(orders = [], catalogProducts = []) {
  const now = Date.now();
  const services = [];

  orders.forEach((order) => {
    if (order.orderStatus === 'cancelled') return;
    (order.items || []).forEach((item) => {
      const catalogProduct = catalogProducts.find((p) =>
        Number(p.id) === Number(item.productId || item.product?.id)
        || (item.product?.slug && p.slug === item.product.slug),
      ) || item.product || null;

      const catalogPkg = catalogProduct?.packages?.find((pkg) =>
        String(pkg.id) === String(item.packageId || item.package?.id),
      ) || item.package || null;

      const durationDays = estimateDurationDays(item, catalogPkg);
      const startDate = new Date(order.updatedAt || order.createdAt || now);
      const startMs = startDate.getTime();
      const endMs = startMs + durationDays * 24 * 60 * 60 * 1000;
      const daysLeft = Math.ceil((endMs - now) / (24 * 60 * 60 * 1000));
      const elapsedPct = Math.max(0, Math.min(100, Math.round(((now - startMs) / Math.max(1, endMs - startMs)) * 100)));

      let state = 'pending';
      let stateLabel = order.statusLabel || 'Chờ kích hoạt';
      if (order.orderStatus === 'completed') {
        if (daysLeft <= 0) {
          state = 'expired';
          stateLabel = 'Đã hết hạn';
        } else if (daysLeft <= 7) {
          state = 'expiring';
          stateLabel = `Sắp hết hạn (${daysLeft} ngày)`;
        } else {
          state = 'active';
          stateLabel = 'Đang hoạt động';
        }
      } else if (['confirmed', 'processing', 'paid'].includes(order.orderStatus)) {
        state = 'pending';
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
        packageName: item.packageName || catalogPkg?.label || catalogPkg?.name || 'Gói tiêu chuẩn',
        accountType: item.accountType || catalogPkg?.accountType || 'Tài khoản bản quyền',
        quantity: Number(item.quantity || 1),
        unitPrice: Number(item.unitPrice || item.lineTotal || 0),
        durationDays,
        warrantyDays: Number(catalogPkg?.warrantyDays || item.package?.warrantyDays || durationDays),
        startDate,
        endDate: new Date(endMs),
        daysLeft,
        remainingPct: state === 'expired' ? 0 : Math.max(4, 100 - elapsedPct),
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
    return b.startDate.getTime() - a.startDate.getTime();
  });
}
