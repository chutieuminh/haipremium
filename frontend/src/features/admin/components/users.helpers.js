import { createMicroTiltHandlers } from "../../../shared/utils/tactile3d";

export const kpiTilt = createMicroTiltHandlers(2.4);

export function formatUserDate(value) {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
