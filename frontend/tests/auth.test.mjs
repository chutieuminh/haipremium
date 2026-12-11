import test from 'node:test';
import assert from 'node:assert/strict';

import {
  extractApiError,
  isValidEmail,
  isValidPhone,
  normalizeEmail,
  normalizePhone,
  utf8ByteLength,
  validateLoginForm,
  validateRegisterForm,
} from '../src/features/auth/authValidation.js';
import {
  getAccessToken,
  getSessionVersion,
  invalidateSession,
  publishSession,
  subscribeSession,
  updateSessionUser,
} from '../src/services/api/session.js';

test('normalizeEmail preserves Gmail dots and plus tags while trimming and lowercasing', () => {
  assert.equal(normalizeEmail('  Tran.Minh+Shop@Gmail.COM  '), 'tran.minh+shop@gmail.com');
  assert.equal(isValidEmail('tran.minh@gmail.com'), true);
  assert.equal(isValidEmail('not-an-email'), false);
  assert.equal(isValidEmail(`${'a'.repeat(186)}@b.co`), false);
});

test('phone validation accepts Vietnamese and international formats and rejects letters', () => {
  assert.equal(normalizePhone('  0901   234 567  '), '0901 234 567');
  assert.equal(isValidPhone('0901 234 567'), true);
  assert.equal(isValidPhone('+84 901-234-567'), true);
  assert.equal(isValidPhone('(028) 3812 3456'), true);
  assert.equal(isValidPhone('abcdefghij'), false);
  assert.equal(isValidPhone('1234567'), false);
  assert.equal(isValidPhone('1234567890123456'), false);
});

test('validateLoginForm does not artificially enforce 8-char minLength on existing passwords', () => {
  assert.equal(validateLoginForm({ email: 'user@example.com', password: '123' }), '');
  assert.notEqual(validateLoginForm({ email: 'bad', password: '123' }), '');
  assert.notEqual(validateLoginForm({ email: 'user@example.com', password: '' }), '');
});

test('validateRegisterForm enforces required phone, confirmPassword, UTF-8 byte limit and terms', () => {
  const valid = {
    fullName: 'Nguyễn Văn A',
    email: 'nguyen.a@gmail.com',
    phone: '0901 234 567',
    password: 'Password123',
    confirmPassword: 'Password123',
    agreed: true,
  };
  assert.equal(validateRegisterForm(valid), '');
  assert.match(validateRegisterForm({ ...valid, fullName: '   ' }), /Họ tên/);
  assert.match(validateRegisterForm({ ...valid, phone: '' }), /số điện thoại/i);
  assert.match(validateRegisterForm({ ...valid, phone: 'abcdefgh' }), /Số điện thoại/);
  assert.match(validateRegisterForm({ ...valid, password: 'short', confirmPassword: 'short' }), /8 ký tự/);
  const vnLong = 'ệ'.repeat(30); // 30 chars, 90 UTF-8 bytes
  assert.equal(utf8ByteLength(vnLong), 90);
  assert.match(validateRegisterForm({ ...valid, password: vnLong, confirmPassword: vnLong }), /72 byte/);
  assert.match(validateRegisterForm({ ...valid, confirmPassword: 'OtherPassword123' }), /không khớp/);
  assert.match(validateRegisterForm({ ...valid, agreed: false }), /điều khoản/);
});

test('extractApiError surfaces field validation messages from backend 422 payloads', () => {
  const err = Object.assign(new Error('Dữ liệu gửi lên chưa hợp lệ.'), {
    status: 422,
    errors: [{ field: 'phone', message: 'Số điện thoại không hợp lệ (cần 8–15 chữ số).' }],
  });
  assert.equal(extractApiError(err), 'Số điện thoại không hợp lệ (cần 8–15 chữ số).');
  assert.equal(extractApiError(new Error('Email hoặc mật khẩu không chính xác.')), 'Email hoặc mật khẩu không chính xác.');
});

test('updateSessionUser updates subscriber user state without resetting token or sessionVersion', () => {
  invalidateSession();
  publishSession({ user: { id: 1, fullName: 'Old Name' }, accessToken: 'tok-1' }, true);
  const versionBefore = getSessionVersion();
  let seen = null;
  const unsub = subscribeSession((payload) => { seen = payload; });
  try {
    updateSessionUser({ id: 1, fullName: 'New Name', phone: '0901234567' });
    assert.equal(getAccessToken(), 'tok-1');
    assert.equal(getSessionVersion(), versionBefore);
    assert.equal(seen.user.fullName, 'New Name');
    assert.equal(seen.user.phone, '0901234567');
  } finally {
    unsub();
  }
});
