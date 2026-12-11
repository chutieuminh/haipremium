import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import app from '../src/app.js';
import { sequelize } from '../src/config.js';
import { AuditLog, Cart, RefreshToken, User, Setting } from '../src/models.js';
import { invalidateSystemControlsCache } from '../src/services/systemControls.js';
test.beforeEach(t => { invalidateSystemControlsCache(); t.mock.method(Setting, 'findAll', async () => []); t.mock.method(Setting, 'findOne', async () => null); });
import { hashToken, signAccessToken, signRefreshToken } from '../src/common/tokens.js';
import { canonicalPhoneNumber, phoneDuplicateCandidates } from '../src/services/validation.js';

let server;
let base;

const request = async (route, { method = 'POST', body, cookie, bearer } = {}) => {
  const response = await fetch(base + route, {
    method,
    headers: {
      ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      ...(cookie ? { Cookie: `hp_refresh=${cookie}` } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return {
    status: response.status,
    headers: response.headers,
    setCookie: response.headers.getSetCookie ? response.headers.getSetCookie() : [response.headers.get('set-cookie')].filter(Boolean),
    data: await response.json(),
  };
};

test.before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
});

test.after(async () => {
  server?.close();
  await sequelize.close();
});

test('register requires valid phone, matching confirmPassword, <=72 UTF-8 bytes, preserves Gmail dots and returns 201', async (t) => {
  const tx = { LOCK: { UPDATE: 'UPDATE' } };
  let createdUser = null;
  let createdCart = null;
  let auditCalls = 0;

  t.mock.method(sequelize, 'transaction', async (cb) => cb(tx));
  t.mock.method(User, 'findOne', async () => null);
  t.mock.method(User, 'create', async (data) => {
    createdUser = { ...data, id: 10, status: 'active', createdAt: new Date() };
    return createdUser;
  });
  t.mock.method(Cart, 'create', async (data) => {
    createdCart = data;
    return { id: 1, ...data };
  });
  t.mock.method(RefreshToken, 'create', async (data) => ({
    ...data,
    id: 41,
    async save() {},
  }));
  t.mock.method(AuditLog, 'create', async () => {
    auditCalls++;
    return {};
  });

  // Missing phone -> 422
  const noPhone = await request('/auth/register', {
    body: {
      fullName: 'Trần Minh',
      email: 'tran.minh@gmail.com',
      phone: '',
      password: 'Password123',
      confirmPassword: 'Password123',
    },
  });
  assert.equal(noPhone.status, 422);

  // Invalid phone characters -> 422
  const badPhone = await request('/auth/register', {
    body: {
      fullName: 'Trần Minh',
      email: 'tran.minh@gmail.com',
      phone: 'abcdefghij',
      password: 'Password123',
      confirmPassword: 'Password123',
    },
  });
  assert.equal(badPhone.status, 422);

  // Mismatched confirmPassword -> 422
  const mismatch = await request('/auth/register', {
    body: {
      fullName: 'Trần Minh',
      email: 'tran.minh@gmail.com',
      phone: '0901 234 567',
      password: 'Password123',
      confirmPassword: 'Password456',
    },
  });
  assert.equal(mismatch.status, 422);

  // > 72 UTF-8 bytes Vietnamese password -> 422
  const longUtf8 = 'ệ'.repeat(30); // 30 chars, 90 UTF-8 bytes
  const tooLong = await request('/auth/register', {
    body: {
      fullName: 'Trần Minh',
      email: 'tran.minh@gmail.com',
      phone: '0901 234 567',
      password: longUtf8,
      confirmPassword: longUtf8,
    },
  });
  assert.equal(tooLong.status, 422);

  // Valid registration -> 201, preserves Gmail dot, sets HttpOnly cookie, omits Server-Timing
  const ok = await request('/auth/register', {
    body: {
      fullName: '  Trần Minh  ',
      email: '  Tran.Minh@Gmail.com  ',
      phone: '  0901  234 567 ',
      password: 'Password123',
      confirmPassword: 'Password123',
    },
  });
  assert.equal(ok.status, 201, JSON.stringify(ok.data));
  assert.equal(createdUser.email, 'tran.minh@gmail.com');
  assert.equal(createdUser.phone, '0901 234 567');
  assert.equal(createdUser.fullName, 'Trần Minh');
  assert.equal(createdCart.userId, 10);
  assert.equal(ok.data.data.user.email, 'tran.minh@gmail.com');
  assert.ok(ok.data.data.accessToken);
  assert.equal(ok.headers.get('server-timing'), null);
  assert.ok(ok.setCookie.some((c) => c.startsWith('hp_refresh=') && c.includes('HttpOnly')));
  assert.equal(auditCalls, 1);
});

test('register maps concurrent SequelizeUniqueConstraintError to 409 email-in-use message', async (t) => {
  t.mock.method(User, 'findOne', async () => null);
  t.mock.method(sequelize, 'transaction', async () => {
    const err = new Error('Duplicate');
    err.name = 'SequelizeUniqueConstraintError';
    throw err;
  });

  const res = await request('/auth/register', {
    body: {
      fullName: 'Nguyễn Văn A',
      email: 'dup.user@gmail.com',
      phone: '0901234567',
      password: 'Password123',
      confirmPassword: 'Password123',
    },
  });
  assert.equal(res.status, 409);
  assert.equal(res.data.message, 'Email này đã được sử dụng.');
});

test('login preserves Gmail dots, checks bcrypt outside DB lock, rejects >72-byte and blocked users', async (t) => {
  const passwordHash = await bcrypt.hash('CorrectPass123', 12);
  const activeUser = {
    id: 5,
    fullName: 'Admin User',
    email: 'admin.user@gmail.com',
    phone: '0901234567',
    passwordHash,
    role: 'admin',
    status: 'active',
  };
  const blockedUser = { ...activeUser, id: 6, email: 'blocked.user@gmail.com', status: 'blocked' };

  let transactionCalls = 0;
  const tx = { LOCK: { UPDATE: 'UPDATE' } };
  t.mock.method(sequelize, 'transaction', async (cb) => {
    transactionCalls++;
    return cb(tx);
  });
  t.mock.method(User, 'findOne', async (opts) => {
    // Must not lock row during initial read before bcrypt
    assert.equal(opts.lock, undefined);
    if (opts.where.email === activeUser.email) return activeUser;
    if (opts.where.email === blockedUser.email) return blockedUser;
    return null;
  });
  t.mock.method(User, 'findByPk', async (id, opts) => {
    assert.equal(opts.lock, tx.LOCK.UPDATE);
    return id === 5 ? activeUser : blockedUser;
  });
  t.mock.method(RefreshToken, 'create', async (data) => ({
    ...data,
    id: 77,
    async save() {},
  }));
  t.mock.method(AuditLog, 'create', async () => ({}));

  // Unknown email -> 401, no DB transaction opened
  const unknown = await request('/auth/login', {
    body: { email: 'missing@gmail.com', password: 'CorrectPass123' },
  });
  assert.equal(unknown.status, 401);
  assert.equal(transactionCalls, 0);

  // Over 72-byte password -> 401, no DB transaction opened
  const tooLong = await request('/auth/login', {
    body: { email: 'admin.user@gmail.com', password: 'A'.repeat(73) },
  });
  assert.equal(tooLong.status, 401);
  assert.equal(transactionCalls, 0);

  // Blocked account -> 403, no DB transaction opened
  const blocked = await request('/auth/login', {
    body: { email: 'blocked.user@gmail.com', password: 'CorrectPass123' },
  });
  assert.equal(blocked.status, 403);
  assert.equal(transactionCalls, 0);

  // Valid admin email with dots & uppercase -> 200
  const ok = await request('/auth/login', {
    body: { email: '  Admin.User@Gmail.com ', password: 'CorrectPass123' },
  });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.equal(ok.data.data.user.email, 'admin.user@gmail.com');
  assert.equal(transactionCalls, 1);
  assert.equal(ok.headers.get('server-timing'), null);
});

test('refresh clears cookie and revokes session family when rotated token is replayed', async (t) => {
  const customer = { id: 2, role: 'customer', email: 'c@example.com', status: 'active' };
  const oldToken = signRefreshToken(customer, 99);
  const tx = { LOCK: { UPDATE: 'UPDATE' } };
  let revokedWhere = null;

  t.mock.method(sequelize, 'transaction', async (cb) => cb(tx));
  t.mock.method(User, 'findByPk', async () => customer);
  t.mock.method(RefreshToken, 'findOne', async () => null);
  t.mock.method(RefreshToken, 'update', async (_data, opts) => {
    revokedWhere = opts.where;
    return [1];
  });
  t.mock.method(AuditLog, 'create', async () => ({}));

  const res = await request('/auth/refresh', { cookie: oldToken });
  assert.equal(res.status, 401);
  assert.deepEqual(revokedWhere, { id: 99, userId: 2, revokedAt: null });
  assert.ok(res.setCookie.some((c) => c.startsWith('hp_refresh=;') || c.includes('Expires=Thu, 01 Jan 1970')));
});

test('logout revokes session using Bearer token fallback when cookie is absent', async (t) => {
  const customer = { id: 2, role: 'customer', email: 'c@example.com', status: 'active' };
  const accessToken = signAccessToken(customer, 55, 'ver-hash');
  let revokedWhere = null;

  t.mock.method(RefreshToken, 'update', async (_data, opts) => {
    revokedWhere = opts.where;
    return [1];
  });
  t.mock.method(AuditLog, 'create', async () => ({}));

  const res = await request('/auth/logout', { bearer: accessToken });
  assert.equal(res.status, 200);
  assert.deepEqual(revokedWhere, { id: 55, userId: 2, revokedAt: null });
});

test('change-password rejects same password, mismatched confirmPassword, and revokes sessions on success', async (t) => {
  const currentHash = await bcrypt.hash('OldPassword123', 12);
  const userRecord = {
    id: 2,
    role: 'customer',
    email: 'c@example.com',
    status: 'active',
    passwordHash: currentHash,
    async save() {},
  };
  const accessToken = signAccessToken(userRecord, 88, hashToken('active-rt'));
  const tx = { LOCK: { UPDATE: 'UPDATE' } };
  let revokedAll = false;

  t.mock.method(sequelize, 'transaction', async (cb) => cb(tx));
  t.mock.method(RefreshToken, 'findOne', async () => ({
    id: 88,
    userId: 2,
    tokenHash: hashToken('active-rt'),
    expiresAt: new Date(Date.now() + 60000),
    revokedAt: null,
  }));
  t.mock.method(User, 'findByPk', async () => userRecord);
  t.mock.method(RefreshToken, 'update', async (_data, opts) => {
    if (opts.where.userId === 2 && opts.where.revokedAt === null) revokedAll = true;
    return [1];
  });
  t.mock.method(AuditLog, 'create', async () => ({}));

  // Same password -> 422
  const same = await request('/auth/change-password', {
    method: 'PUT',
    bearer: accessToken,
    body: {
      currentPassword: 'OldPassword123',
      newPassword: 'OldPassword123',
      confirmPassword: 'OldPassword123',
    },
  });
  assert.equal(same.status, 422);

  // Confirm mismatch -> 422
  const mismatch = await request('/auth/change-password', {
    method: 'PUT',
    bearer: accessToken,
    body: {
      currentPassword: 'OldPassword123',
      newPassword: 'NewPassword123',
      confirmPassword: 'DifferentPassword123',
    },
  });
  assert.equal(mismatch.status, 422);

  // Valid change -> 200, revokes all sessions, clears cookie
  const ok = await request('/auth/change-password', {
    method: 'PUT',
    bearer: accessToken,
    body: {
      currentPassword: 'OldPassword123',
      newPassword: 'NewPassword123',
      confirmPassword: 'NewPassword123',
    },
  });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.equal(revokedAll, true);
  assert.ok(await bcrypt.compare('NewPassword123', userRecord.passwordHash));
  assert.ok(ok.setCookie.some((c) => c.startsWith('hp_refresh=;') || c.includes('Expires=Thu, 01 Jan 1970')));
});

test('canonicalPhoneNumber normalizes VN and international formats and blocks duplicate phones on register and profile update', async (t) => {
  for (const variant of [
    '0901234567',
    '0901 234 567',
    '0901-234-567',
    '(0901) 234.567',
    '+84 901 234 567',
    '+84 0901 234 567',
    '84901234567',
  ]) {
    assert.equal(canonicalPhoneNumber(variant), '0901234567');
    assert.deepEqual(phoneDuplicateCandidates(variant), ['0901234567', '84901234567', '840901234567']);
  }
  assert.equal(canonicalPhoneNumber('+1 (415) 555-0199'), '+14155550199');
  assert.deepEqual(phoneDuplicateCandidates('+1 (415) 555-0199'), ['14155550199']);

  // Duplicate phone during register -> 409
  t.mock.method(User, 'findOne', async ({ where }) => {
    if (where.email) return null;
    if (where.phone) return { id: 99, phone: '0901234567' };
    return null;
  });
  const dupReg = await request('/auth/register', {
    body: {
      fullName: 'Người Dùng Mới',
      email: 'fresh@gmail.com',
      phone: '+84 901 234 567',
      password: 'Password123',
      confirmPassword: 'Password123',
    },
  });
  assert.equal(dupReg.status, 409);
  assert.match(dupReg.data.message, /Số điện thoại/i);

  // Profile update: rejects clearing customer phone (422) and rejects duplicate phone (409)
  const sessionHash = hashToken('profile-refresh-token');
  const userRecord = {
    id: 5,
    fullName: 'Khách Cũ',
    email: 'khach@gmail.com',
    phone: '0911111111',
    role: 'customer',
    status: 'active',
    async save() {},
  };
  const accessToken = signAccessToken(userRecord, 71, sessionHash);
  t.mock.method(RefreshToken, 'findOne', async () => ({
    id: 71,
    userId: 5,
    tokenHash: sessionHash,
    expiresAt: new Date(Date.now() + 60_000),
    revokedAt: null,
  }));
  t.mock.method(User, 'findByPk', async () => userRecord);
  t.mock.method(sequelize, 'transaction', async (cb) => cb({ LOCK: { UPDATE: 'UPDATE' } }));

  const clearPhone = await request('/auth/profile', {
    method: 'PUT',
    bearer: accessToken,
    body: { fullName: 'Khách Cũ', phone: '' },
  });
  assert.equal(clearPhone.status, 422);

  const dupProfile = await request('/auth/profile', {
    method: 'PUT',
    bearer: accessToken,
    body: { fullName: 'Khách Cũ', phone: '0901 234 567' },
  });
  assert.equal(dupProfile.status, 409);
  assert.match(dupProfile.data.message, /Số điện thoại/i);
});
