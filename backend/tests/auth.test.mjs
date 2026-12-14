import test from 'node:test';
import { createHmac } from 'node:crypto';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import app from '../src/app.js';
import { env, sequelize } from '../src/config.js';
import { AuditLog, Cart, PasswordResetToken, RefreshToken, User, Setting } from '../src/models.js';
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


test('email registration sends a one-time code and grants completion without issuing a session', { timeout: 10_000 }, async (t) => {
  const tx = { LOCK: { UPDATE: 'UPDATE' } };
  const previousMail = { resendApiKey: env.resendApiKey, passwordResetEmailFrom: env.passwordResetEmailFrom };
  Object.assign(env, { resendApiKey: 'test-key', passwordResetEmailFrom: 'test@example.com' });
  t.after(() => Object.assign(env, previousMail));

  let account;
  let challenge;
  let code;
  let finishDelivery;
  const delivered = new Promise(resolve => { finishDelivery = resolve; });
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url !== 'https://api.resend.com/emails') return realFetch(url, options);
    const message = JSON.parse(options.body);
    code = message.text.match(/là: (\d{6})/)?.[1];
    assert.doesNotMatch(message.text, /https?:\/\//);
    return new Response(null, { status: code ? 200 : 400 });
  });
  t.mock.method(User, 'findOne', async () => account ?? null);
  t.mock.method(User, 'findOrCreate', async ({ where, defaults }) => {
    account = { id: 10, status: 'active', ...where, ...defaults };
    return [account, true];
  });
  t.mock.method(User, 'findByPk', async () => account);
  t.mock.method(sequelize, 'transaction', async cb => cb(tx));
  t.mock.method(PasswordResetToken, 'findOne', async ({ where }) => {
    if (where.purpose && challenge?.otpDigest && challenge.otpSentAt && !challenge.usedAt) return challenge;
    return null;
  });
  t.mock.method(PasswordResetToken, 'destroy', async () => 0);
  t.mock.method(PasswordResetToken, 'create', async values => {
    challenge = { id: 1, otpAttempts: 0, ...values, async save() {} };
    return challenge;
  });
  t.mock.method(PasswordResetToken, 'update', async (values, { where }) => {
    if (where.id === challenge.id) Object.assign(challenge, values);
    if (where.userId || where.tokenHash) finishDelivery(Boolean(where.userId));
    return [1];
  });

  const invalid = await request('/auth/register', { body: { email: 'khong-hop-le' } });
  assert.equal(invalid.status, 422);
  const signup = await request('/auth/register', {
    body: { email: '  Tran.Minh@Gmail.com  ', password: 'IgnoredPassword123' },
  });
  assert.equal(signup.status, 202);
  assert.equal(signup.data.data, null);
  assert.deepEqual(signup.setCookie, []);
  assert.equal(await delivered, true);
  assert.equal(account.email, 'tran.minh@gmail.com');
  assert.equal(account.registrationPending, true);
  assert.equal(await bcrypt.compare('IgnoredPassword123', account.passwordHash), false);
  assert.match(challenge.otpDigest, /^[a-f0-9]{64}$/);

  const verify = (purpose, value = code) => request('/auth/email-code/verify', {
    body: { email: account.email, purpose, code: value },
  });
  assert.equal((await verify('reset')).status, 400);
  assert.equal(challenge.otpAttempts, 0);
  const wrong = code === '000000' ? '000001' : '000000';
  assert.equal((await verify('register', wrong)).status, 400);
  assert.equal(challenge.otpAttempts, 1);
  const verified = await verify('register');
  assert.equal(verified.status, 200);
  assert.deepEqual(verified.setCookie, []);
  assert.equal(challenge.tokenHash, hashToken(verified.data.data.token));
  assert.equal(challenge.otpDigest, null);
  assert.equal((await verify('register')).status, 400);
});

test('reset verification stops accepting a code after five wrong attempts', async (t) => {
  const email = 'customer@example.com';
  const validCode = '012345';
  const tokenHash = hashToken('test-otp-challenge');
  const otpDigest = createHmac('sha256', env.jwtRefreshSecret)
    .update(`account-email-code:v1:${tokenHash}:${validCode}`).digest('hex');
  const record = { tokenHash, otpDigest, usedAt: null, otpAttempts: 0, async save() {} };
  t.mock.method(User, 'findOne', async () => ({ id: 1, status: 'active', registrationPending: false }));
  t.mock.method(PasswordResetToken, 'findOne', async () => record.usedAt ? null : record);
  t.mock.method(sequelize, 'transaction', async cb => cb({ LOCK: { UPDATE: 'UPDATE' } }));

  const verify = (code) => request('/auth/email-code/verify', { body: { email, code, purpose: 'reset' } });
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    assert.equal((await verify('012346')).status, 400);
    assert.equal(record.otpAttempts, attempt);
  }
  assert.ok(record.usedAt);
  assert.equal((await verify(validCode)).status, 400);
});

test('verification consumes the link and activates only the mailbox-confirmed registration', async (t) => {
  const account = { id: 10, status: 'active', role: 'customer', registrationPending: true, async save() {} };
  const token = { userId: 10, usedAt: null, expiresAt: new Date(Date.now() + 60_000) };
  const raw = 'a'.repeat(64);
  t.mock.method(User, 'findByPk', async () => account);
  t.mock.method(User, 'findOne', async () => null);
  t.mock.method(Cart, 'create', async values => assert.equal(values.userId, account.id));
  t.mock.method(PasswordResetToken, 'findOne', async ({ where }) => (
    where.tokenHash === hashToken(raw) && !token.usedAt ? token : null
  ));
  t.mock.method(PasswordResetToken, 'update', async ({ usedAt }) => { token.usedAt = usedAt; return [1]; });
  t.mock.method(RefreshToken, 'update', async () => [0]);
  t.mock.method(AuditLog, 'create', async () => ({}));
  t.mock.method(sequelize, 'transaction', async cb => cb({ LOCK: { UPDATE: 'UPDATE' } }));

  const body = { token: raw, newPassword: 'VerifiedPass123', confirmPassword: 'VerifiedPass123' };
  const incomplete = await request('/auth/password-reset/confirm', { body });
  assert.equal(incomplete.status, 422);
  assert.equal(account.registrationPending, true);
  const complete = await request('/auth/password-reset/confirm', {
    body: { ...body, fullName: 'Nguyễn Văn A', phone: '0901 234 567' },
  });
  assert.equal(complete.status, 200, JSON.stringify(complete.data));
  assert.equal(complete.data.data.registration, true);
  assert.equal(account.registrationPending, false);
  assert.equal(await bcrypt.compare(body.newPassword, account.passwordHash), true);
  assert.equal((await request('/auth/password-reset/confirm', { body })).status, 400);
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

test('refresh preserves a recent concurrent rotation and revokes a later replay', async (t) => {
  const customer = { id: 2, role: 'customer', email: 'c@example.com', status: 'active' };
  const oldToken = signRefreshToken(customer, 99);
  const tx = { LOCK: { UPDATE: 'UPDATE' } };
  let revokedWhere = null;

  t.mock.method(sequelize, 'transaction', async (cb) => cb(tx));
  t.mock.method(User, 'findByPk', async () => customer);
  const rotatedSession = { previousTokenHash: hashToken(oldToken), rotatedAt: new Date() };
  t.mock.method(RefreshToken, 'findOne', async ({ where }) => where.id === 99 ? rotatedSession : null);
  t.mock.method(RefreshToken, 'update', async (_data, opts) => {
    revokedWhere = opts.where;
    return [1];
  });
  t.mock.method(AuditLog, 'create', async () => ({}));

  const concurrent = await request('/auth/refresh', { cookie: oldToken });
  assert.equal(concurrent.status, 409);
  assert.deepEqual(concurrent.setCookie, []);
  assert.equal(revokedWhere, null);

  rotatedSession.rotatedAt = new Date(Date.now() - 60_000);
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
  let resetLinksRevoked = false;
  t.mock.method(PasswordResetToken, 'update', async (_values, options) => {
    resetLinksRevoked = options.where.userId === 2;
    return [1];
  });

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
  assert.equal(resetLinksRevoked, true);
  assert.ok(await bcrypt.compare('NewPassword123', userRecord.passwordHash));
  assert.ok(ok.setCookie.some((c) => c.startsWith('hp_refresh=;') || c.includes('Expires=Thu, 01 Jan 1970')));
});

test('canonicalPhoneNumber normalizes VN and international formats and blocks duplicate phones on profile update', async (t) => {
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

  t.mock.method(User, 'findOne', async ({ where }) => (
    where.phone ? { id: 99, phone: '0901234567' } : null
  ));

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
