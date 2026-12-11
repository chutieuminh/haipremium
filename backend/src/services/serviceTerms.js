const DAY = 86400000;
const VN_OFFSET = 7 * 3600000;
const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function parseDuration(value, strict = false) {
  const text = normalize(value);
  if (!text) return null;
  // Fractional and negative quantities are ambiguous; do not interpret their suffix as an integer.
  if (/\d[.,]\d/.test(text) || /(?:^|\s)-\d/.test(text) || (strict && /^[-+]\s*\d/.test(text))) return null;
  const pattern = /(?<![\d.,])([1-9]\d*)\s*(nam|thang|ngay|years?|months?|days?|[ymtd])\b/g;
  const matches = [...text.matchAll(pattern)];
  if (!matches.length) return null;
  if (strict && text.replace(pattern, '').replace(/[\s,;+]+/g, '').replace(/va|and/g, '') !== '') return null;
  const parts = matches.map(match => ({ amount: Number(match[1]), unit: /^(nam|y)/.test(match[2]) ? 'year' : /^(thang|m|t)/.test(match[2]) ? 'month' : 'day' }));
  if (parts.some(p => !Number.isSafeInteger(p.amount) || p.amount > 10000)) return null;
  // Do not combine unrelated durations in a product label; only contiguous duration expressions.
  if (!strict && matches.length > 1 && matches.slice(1).some((m,i) => !/^(?:\s|,|va|and)*$/.test(text.slice(matches[i].index+matches[i][0].length,m.index)))) return parts[0];
  return parts.length === 1 ? parts[0] : { parts };
}
export function addServiceDuration(start, duration) {
  if (!duration || start == null) return null;
  const ms = new Date(start).getTime();
  if (!Number.isFinite(ms)) return null;
  const parts = duration.parts || [duration];
  const months = parts.reduce((sum,p)=>sum+(p.unit==='year'?p.amount*12:p.unit==='month'?p.amount:0),0);
  const days = parts.reduce((sum,p)=>sum+(p.unit==='day'?p.amount:0),0);
  const local = new Date(ms + VN_OFFSET);
  const originalDay = local.getUTCDate();
  local.setUTCDate(1);
  local.setUTCMonth(local.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 0)).getUTCDate();
  local.setUTCDate(Math.min(originalDay,lastDay));
  const result = new Date(local.getTime() - VN_OFFSET + days * DAY);
  return Number.isFinite(result.getTime()) && result.getUTCFullYear() <= 9999 ? result : null;
}
export function serviceDuration(item, catalogPkg) {
  if (item?.durationSnapshot != null) return parseDuration(item.durationSnapshot, true);
  if (item?.components?.length || /combo/i.test(item?.accountType || '')) return parseDuration(item.package?.duration,true) || parseDuration(catalogPkg?.duration,true);
  return parseDuration(item?.packageName) || parseDuration(item?.package?.duration,true) || parseDuration(catalogPkg?.duration,true);
}
