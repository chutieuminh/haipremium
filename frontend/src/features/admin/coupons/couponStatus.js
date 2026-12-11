export function couponStatus(item, now = Date.now()) {
  if (!item.isActive) return {key:'disabled',label:'Đã tắt'};
  if (item.endDate && new Date(item.endDate).getTime() < now) return {key:'expired',label:'Hết hạn'};
  if (item.startDate && new Date(item.startDate).getTime() > now) return {key:'scheduled',label:'Chưa đến hạn'};
  if (Number(item.usageLimit)>0 && Number(item.usedCount)>=Number(item.usageLimit)) return {key:'used',label:'Hết lượt'};
  return {key:'active',label:'Đang hoạt động'};
}

