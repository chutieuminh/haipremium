export const ORDER_STATES = [
  { value: 'all', label: 'Tất cả' },
  { value: 'pending', label: 'Chờ xác nhận' },
  { value: 'processing', label: 'Đang xử lý' },
  { value: 'completed', label: 'Hoàn thành' },
  { value: 'cancelled', label: 'Đã hủy / đóng' },
];
export function orderState(status) {
  if (['pending','pending_payment','payment_review'].includes(status)) return 'pending';
  if (['processing','confirmed','paid'].includes(status)) return 'processing';
  if (status === 'completed') return 'completed';
  if (['cancelled','refunded'].includes(status)) return 'cancelled';
  return 'unknown';
}
export const orderLabel = order => orderState(order.orderStatus) === 'unknown' ? 'Không xác định' : order.orderStatus === 'refunded' ? 'Đã đóng' : ORDER_STATES.find(s => s.value === orderState(order.orderStatus))?.label;
const displayFormatter = new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'});
export const displayDate = value => { if(!value)return '-'; const d=new Date(value);return Number.isFinite(d.getTime())?displayFormatter.format(d):'-'; };

export function buildOrderSupportMessage(order) {
  const packages = (order.items || [])
    .map(({ productName, packageName }) => (
      [...new Set([productName?.trim(), packageName?.trim()].filter(Boolean))].join(' — ')
    ))
    .filter(Boolean);

  return [
    `Chào Hải Premium, mình cần hỗ trợ đơn ${order.orderCode}.`,
    ...(packages.length ? [`Sản phẩm: ${packages.join('; ')}.`] : []),
    'Vấn đề mình gặp là: …',
  ].join('\n');
}

export function summarizeOrders(orders) {
  const counts={all:orders.length,pending:0,processing:0,completed:0,cancelled:0};let spent=0;
  for(const o of orders){const s=orderState(o.orderStatus);if(s in counts)counts[s]++;if(s==='completed')spent+=Number(o.total)||0;}
  return {counts,spent};
}
