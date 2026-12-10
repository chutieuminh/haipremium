export function warrantyLabel(pkg) {
  const mode=pkg.warrantyMode || (Number(pkg.warrantyDays) ? (/bảo hành\s+trọn\s+(gói|thời hạn)/i.test(pkg.name||'')?'full':'days') : 'none');
  return mode==='full'?'Bảo hành trọn thời hạn':mode==='none'?'Không bảo hành':`Bảo hành ${pkg.warrantyDays} ngày`;
}
export function sharedUsersLabel(pkg) {
  const value=String(pkg.sharedUsers||'').trim();
  return value ? `Dùng chung ${value}${/người/i.test(value)?'':' người'}` : '';
}
