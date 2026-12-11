import { AppError } from '../common/http.js';

export function pageParams(query, defaultLimit = 20) {
  const page = Number(query.page ?? 1);
  const limit = Number(query.limit ?? defaultLimit);
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100)
    throw new AppError('Thông số phân trang không hợp lệ.', 422);
  return { page, limit, offset: (page - 1) * limit };
}
export function validateMoney(value, name) {
  if (value === null || value === '' || !Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > 9999999999.99 || Math.abs(Number(value) - Math.round(Number(value) * 100) / 100) > 0.000001)
    throw new AppError('Giá trị không hợp lệ: ' + name, 422);
}
export function validatePackage(data) {
  if(data.warrantyMode != null && !['none','days','full'].includes(data.warrantyMode)) throw new AppError('Hình thức bảo hành không hợp lệ.',422);
  if(data.warrantyMode === 'days' && !(Number(data.warrantyDays) > 0)) throw new AppError('Số ngày bảo hành phải lớn hơn 0.',422);
  if(data.warrantyMode === 'none' && Number(data.warrantyDays || 0) !== 0) throw new AppError('Gói không bảo hành phải có 0 ngày.',422);
  if(data.sharedUsers != null && (typeof data.sharedUsers !== 'string' || data.sharedUsers.length > 40)) throw new AppError('Số người dùng chung không hợp lệ.',422);
  if (data.costPrice != null) validateMoney(data.costPrice,'costPrice');
  for (const key of ['originalPrice', 'salePrice']) if (data[key] !== undefined) validateMoney(data[key], key);
  for (const key of ['stock','warrantyDays','sortOrder']) if (data[key] !== undefined && (data[key] === null || data[key] === '' || !Number.isSafeInteger(Number(data[key])) || Number(data[key]) < 0 || Number(data[key]) > 4294967295))
    throw new AppError('Số lượng không hợp lệ: ' + key, 422);
  for (const [key,max] of [['name',200],['duration',80]]) if (typeof data[key] !== 'string' || !data[key].trim() || data[key].length > max)
    throw new AppError('Thông tin gói không hợp lệ: ' + key, 422);
  if (Number(data.originalPrice || 0) > 0 && Number(data.originalPrice) < Number(data.salePrice || 0))
    throw new AppError('Giá gốc không được nhỏ hơn giá bán.', 422);
}
export const pick = (input, keys) => Object.fromEntries(keys.filter(key => input[key] !== undefined).map(key => [key, input[key]]));

export const normalizeEmailAddress = (value) => String(value ?? '').trim().toLowerCase();

export const isValidEmailAddress = (value) => {
  const email = normalizeEmailAddress(value);
  return email.length > 0 && email.length <= 190 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
};

export const normalizePhoneNumber = (value) => String(value ?? '').trim().replace(/\s+/g, ' ');

export const canonicalPhoneNumber = (value) => {
  const trimmed = normalizePhoneNumber(value);
  if (!trimmed) return '';
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('840') && digits.length >= 11 && digits.length <= 13) {
    return `0${digits.slice(3)}`;
  }
  if (digits.startsWith('84') && digits.length >= 10 && digits.length <= 12) {
    return `0${digits.slice(2)}`;
  }
  if (!hasPlus && digits.startsWith('0')) {
    return digits;
  }
  return hasPlus ? `+${digits}` : digits;
};

export const phoneDuplicateCandidates = (value) => {
  const canonical = canonicalPhoneNumber(value);
  if (!canonical) return [];
  if (canonical.startsWith('+')) {
    return [canonical.slice(1)];
  }
  if (canonical.startsWith('0') && canonical.length >= 9 && canonical.length <= 11) {
    const withoutZero = canonical.slice(1);
    return [canonical, `84${withoutZero}`, `84${canonical}`];
  }
  return [canonical];
};

export const isValidPhoneNumber = (value) => {
  const phone = normalizePhoneNumber(value);
  if (!phone || phone.length < 8 || phone.length > 30) return false;
  if (!/^\+?[\d\s().-]+$/.test(phone)) return false;
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15;
};

export const isWithinBcryptLimit = (password) =>
  typeof password === 'string' && Buffer.byteLength(password) <= 72;

export const escapeLike = (value, maxLength = 150) =>
  String(value ?? '').trim().slice(0, maxLength).replace(/[\\%_]/g, '\\$&');

export const parsePositiveId = (value, label = 'ID') => {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1 || !/^\d+$/.test(String(value ?? '').trim())) {
    throw new AppError(`${label} không hợp lệ.`, 422);
  }
  return id;
};
