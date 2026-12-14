export const normalizeEmail = (value) => String(value ?? '').trim().toLowerCase();

export const isValidEmail = (value) => {
  const email = normalizeEmail(value);
  return email.length > 0 && email.length <= 190 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
};

export const normalizePhone = (value) => String(value ?? '').trim().replace(/\s+/g, ' ');

export const isValidPhone = (value) => {
  const phone = normalizePhone(value);
  if (!phone || phone.length < 8 || phone.length > 30) return false;
  if (!/^\+?[\d\s().-]+$/.test(phone)) return false;
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15;
};

export const utf8ByteLength = (value) => {
  const str = String(value ?? '');
  if (typeof window !== 'undefined' && window.TextEncoder) {
    return new window.TextEncoder().encode(str).length;
  }
  return new Blob([str]).size;
};

export const validateLoginForm = ({ email, password }) => {
  if (!isValidEmail(email)) return 'Email không hợp lệ.';
  if (!password) return 'Vui lòng nhập mật khẩu.';
  return '';
};

export const extractApiError = (error, fallback = 'Đã xảy ra lỗi. Vui lòng thử lại.') => {
  if (Array.isArray(error?.errors) && error.errors.length > 0) {
    const messages = error.errors
      .map((item) => (typeof item === 'string' ? item : item?.message))
      .filter(Boolean);
    if (messages.length > 0) return messages[0];
  }
  return error?.message || fallback;
};
