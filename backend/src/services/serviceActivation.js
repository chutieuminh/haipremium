import { Order, OrderItem, ProductPackage } from '../models.js';
import { AppError } from '../common/http.js';
import { packageWarrantyMode } from '../common/serializers.js';
import { addServiceDuration, serviceDuration } from './serviceTerms.js';

function explicitDate(value, label) {
  if (value == null || value === '') return null;
  // Require explicit timezone, not a server-local datetime.
  const match = typeof value === 'string' && value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/);
  if (!match) throw new AppError(`${label} cần có múi giờ hợp lệ.`, 422);
  const [,y,m,d,h,min,sec='0'] = match.map((val,i)=>i>=1&&i<=6?Number(val):val);
  if (m<1||m>12||d<1||d>new Date(Date.UTC(y,m,0)).getUTCDate()||h>23||min>59||sec>59)
    throw new AppError(`${label} không hợp lệ.`,422);
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.getUTCFullYear() > 9999) throw new AppError(`${label} không hợp lệ.`, 422);
  return date;
}

export function computeServiceDates(item, activatedAt, { previousExpiry, expiresAt, warrantyExpiresAt } = {}) {
  const start = new Date(activatedAt);
  const prior = previousExpiry ? new Date(previousExpiry) : null;
  const base = prior && prior > start ? prior : start;
  const calculated = addServiceDuration(base, serviceDuration(item, item.package));
  const expiry = expiresAt || calculated;
  if (!expiry || expiry <= start || (prior && expiry <= prior) || (prior && calculated && expiry < calculated))
    throw new AppError('Thời hạn dịch vụ không hợp lệ. Gia hạn phải giữ đủ thời gian còn lại.', 422);
  const mode = item.warrantyModeSnapshot ?? item.package?.warrantyMode ?? packageWarrantyMode({warrantyDays:item.warrantyDaysSnapshot ?? item.package?.warrantyDays,name:item.packageName});
  const days = Number(item.warrantyDaysSnapshot ?? item.package?.warrantyDays ?? 0);
  const warranty = mode === 'none' ? null : mode === 'full' ? expiry : days > 0 ? addServiceDuration(start,{amount:days,unit:'day'}) : null;
  if (warrantyExpiresAt && (mode === 'none' || warrantyExpiresAt <= start || (mode === 'full' && warrantyExpiresAt.getTime() !== expiry.getTime())))
    throw new AppError('Thời hạn bảo hành không hợp lệ.',422);
  return { activatedAt:start,expiresAt:expiry,warrantyExpiresAt:warrantyExpiresAt || warranty };
}

export async function activateOrderItems(order, items, transaction, options = {}, now = new Date()) {
  if (!items.length) throw new AppError('Đơn hàng không có gói để bàn giao.', 422);
  const activatedAt = explicitDate(options.activatedAt, 'Ngày kích hoạt') || now;
  const expiresAt = explicitDate(options.expiresAt, 'Hạn sử dụng');
  const warrantyExpiresAt = explicitDate(options.warrantyExpiresAt, 'Hạn bảo hành');
  if (activatedAt.getTime() > now.getTime() + 60000) throw new AppError('Không thể kích hoạt trong tương lai.', 422);
  if ((expiresAt || warrantyExpiresAt) && items.length !== 1) throw new AppError('Chỉ nhập hạn riêng cho đơn một gói.',422);
  let previousExpiry = null;
  if (order.renewalItemId) {
    const source = await OrderItem.findOne({ where:{id:order.renewalItemId},include:[
      {model:Order,as:'order',required:true,where:{userId:order.userId,orderStatus:'completed'}},
      {model:ProductPackage,as:'package',paranoid:false}
    ],transaction,lock:transaction.LOCK.UPDATE});
    if (!source) throw new AppError('Không tìm thấy đơn gốc để gia hạn.',422);
    previousExpiry = source.expiresAt || addServiceDuration(source.activatedAt || source.order.completedAt,serviceDuration(source,source.package));
    if (!previousExpiry && !expiresAt) throw new AppError('Đơn gốc chưa có hạn chính xác; hãy nhập hạn mới thủ công.',422);
  }
  for (const item of items) {
    const dates = computeServiceDates(item,activatedAt,{previousExpiry,expiresAt,warrantyExpiresAt});
    await item.update(dates,{transaction});
  }
}
