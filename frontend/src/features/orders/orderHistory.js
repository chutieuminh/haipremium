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
const normalize = value => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/đ/gi,'d').toLowerCase().trim();
const vnDate = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'});
export const dateKey = value => { const date=new Date(value); return Number.isFinite(date.getTime()) ? vnDate.format(date) : ''; };
const displayFormatter = new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'});
export const displayDate = value => { if(!value)return '-'; const d=new Date(value);return Number.isFinite(d.getTime())?displayFormatter.format(d):'-'; };
export function filterOrders(orders, { query='', status='all', period='all', sort='newest' }={}, now=new Date()) {
  const q=normalize(query);const date=period==='all'?null:dateKey(new Date(now.getTime()-(Number(period)-1)*86400000));
  const filtered=orders.filter(order=>{
    if(status!=='all'&&orderState(order.orderStatus)!==status)return false;
    if(date && (!dateKey(order.createdAt)||dateKey(order.createdAt)<date))return false;
    return !q || normalize([order.orderCode,...(order.items||[]).flatMap(item=>[item.productName,item.packageName,item.accountType])].join(' ')).includes(q);
  });
  const timestamp=o=>new Date(o.createdAt).getTime()||0;
  return [...filtered].sort((a,b)=>{
    if(sort==='highest')return Number(b.total)-Number(a.total)||timestamp(b)-timestamp(a);
    if(sort==='lowest')return Number(a.total)-Number(b.total)||timestamp(b)-timestamp(a);
    return sort==='oldest'?timestamp(a)-timestamp(b):timestamp(b)-timestamp(a);
  });
}
export function summarizeOrders(orders) {
  const counts={all:orders.length,pending:0,processing:0,completed:0,cancelled:0};let spent=0;
  for(const o of orders){const s=orderState(o.orderStatus);if(s in counts)counts[s]++;if(s==='completed')spent+=Number(o.total)||0;}
  return {counts,spent};
}
