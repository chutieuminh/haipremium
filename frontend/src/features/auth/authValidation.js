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

export const validateRegisterForm = ({ fullName, email, phone, password, confirmPassword, agreed }) => {
  const trimmedName = String(fullName ?? '').trim();
  if (trimmedName.length < 2 || trimmedName.length > 120) {
    return 'Họ tên phải có từ 2 đến 120 ký tự.';
  }
  if (!isValidEmail(email)) {
    return 'Email không hợp lệ.';
  }
  if (!normalizePhone(phone)) {
    return 'Vui lòng nhập số điện thoại.';
  }
  if (!isValidPhone(phone)) {
    return 'Số điện thoại không hợp lệ (cần 8–15 chữ số).';
  }
  if (!password || password.length < 8) {
    return 'Mật khẩu phải có ít nhất 8 ký tự.';
  }
  if (utf8ByteLength(password) > 72) {
    return 'Mật khẩu vượt quá giới hạn 72 byte (lưu ý ký tự tiếng Việt có dấu chiếm nhiều byte hơn).';
  }
  if (confirmPassword !== password) {
    return 'Mật khẩu nhập lại không khớp.';
  }
  if (!agreed) {
    return 'Vui lòng đồng ý với điều khoản sử dụng và chính sách bảo mật.';
  }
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
