import { createMicroTiltHandlers } from "../../../shared/utils/tactile3d";

export const kpiTilt = createMicroTiltHandlers(2.4);

export const ACCOUNT_TYPES = [
  'Tài khoản riêng',
  'Tài khoản dùng chung',
  'Nâng cấp chính chủ',
  'Mã kích hoạt',
  'Thành viên nhóm',
];

export function calcDiscountPercent(originalPrice, salePrice) {
  const orig = Number(originalPrice || 0);
  const sale = Number(salePrice || 0);
  if (orig <= sale || orig <= 0) return 0;
  return Math.round(((orig - sale) / orig) * 100);
}
