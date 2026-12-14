import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { verifyGoogleIdToken } from '../src/modules/auth/google.service.js';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const audience = 'test.apps.googleusercontent.com';
const keys = async () => new Map([['test', publicKey]]);
const claims = { sub: '123456', email: 'Test@gmail.com', email_verified: true, name: 'Test User' };
const sign = (patch = {}, options = {}) => jwt.sign({ ...claims, ...patch }, privateKey,
  { algorithm: 'RS256', keyid: 'test', audience, issuer: 'https://accounts.google.com', expiresIn: '5m', ...options });
test('Google verifies signature, audience, issuer and verified email', async () => {
  assert.deepEqual(await verifyGoogleIdToken(sign(), audience, keys), {
    sub: '123456', email: 'test@gmail.com', fullName: 'Test User'
  });
  for (const token of [sign({ email_verified: false }), sign({}, { audience: 'other' }),
    sign({}, { issuer: 'https://example.com' }), sign({}, { expiresIn: -1 }),
    sign({}, { keyid: 'unknown' }), jwt.sign(claims, 'fake')]) {
    await assert.rejects(verifyGoogleIdToken(token, audience, keys), { statusCode: 401 });
  }
});
test('Google fails closed if configuration or key provider unavailable', async () => {
  await assert.rejects(verifyGoogleIdToken(sign(), '', keys), { statusCode: 503 });
  await assert.rejects(verifyGoogleIdToken(sign(), audience, async () => { throw Error('network'); }), { statusCode: 503 });
});

import { env, sequelize } from '../src/config.js';
import { User, Cart, PasswordResetToken, RefreshToken, AuditLog, Setting } from '../src/models.js';
import { invalidateSystemControlsCache } from '../src/services/systemControls.js';
test.beforeEach(t => { invalidateSystemControlsCache(); t.mock.method(Setting, 'findAll', async () => []); });
import { changePassword, loginGoogle } from '../src/modules/auth/controller.js';
import { putUsersById } from '../src/modules/users/admin.controller.js';
import bcrypt from 'bcryptjs';

test('Google JWKS retries with forceRefresh on rotated kid and normalizes short display names', async () => {
  const calls = [];
  const rotatedKeys = async (forceRefresh) => {
    calls.push(Boolean(forceRefresh));
    return forceRefresh ? new Map([['rotated', publicKey]]) : new Map([['old', publicKey]]);
  };
  const rotatedToken = sign({ name: 'A', email: 'ngoc.minh@gmail.com' }, { keyid: 'rotated' });
  const profile = await verifyGoogleIdToken(rotatedToken, audience, rotatedKeys);
  assert.deepEqual(calls, [false, true]);
  assert.equal(profile.fullName, 'ngoc.minh');

  const expiredToken = sign({}, { expiresIn: -10 });
  await assert.rejects(
    verifyGoogleIdToken(expiredToken, audience, keys),
    (err) => err.statusCode === 401 && err.errors?.[0]?.field === 'credential',
  );
});

test('Google signup, password-confirmed linking, linked login, audit events and blocked/admin rejection', async (t) => {
  const previous = env.googleClientId;
  env.googleClientId = audience;
  t.after(() => { env.googleClientId = previous; });
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({
    keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'test', alg: 'RS256', use: 'sig' }]
  }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=60' } }));
  let account = null;
  let carts = 0;
  const auditEvents = [];
  const hash = await bcrypt.hash('ExistingPass123', 4);
  t.mock.method(User, 'findOne', async ({ where }) => {
    if (where.googleSubject) return account?.googleSubject === where.googleSubject ? account : null;
    return account?.email === where.email ? account : null;
  });
  t.mock.method(User, 'findByPk', async () => account);
  t.mock.method(User, 'create', async (data) => {
    account = { ...data, id: 42, status: 'active', save: async () => {} };
    return account;
  });
  t.mock.method(Cart, 'create', async () => { carts++; });
  t.mock.method(RefreshToken, 'create', async (data) => ({ ...data, id: 1, save: async () => {} }));
  t.mock.method(AuditLog, 'create', async (entry) => {
    auditEvents.push(entry.action);
    return {};
  });
  t.mock.method(sequelize, 'transaction', async (cb) => cb({ LOCK: { UPDATE: 'UPDATE' } }));
  const invoke = async (extra) => {
    const res = { set() {}, cookie() {}, status(code) { this.code = code; return this; }, json(body) { return body; } };
    return loginGoogle({ is: () => true, body: { credential: sign(), ...extra }, ip: '127.0.0.1' }, res);
  };
  assert.equal((await invoke({})).data.next, 'register');
  assert.equal(account, null);
  const created = await invoke({ phone: '0901234567', agreed: true });
  assert.equal(created.data.user.role, 'customer');
  assert.equal(created.data.user.googleSubject, undefined);
  assert.equal(created.data.user.googleLinked, true);
  assert.ok(created.data.accessToken);
  assert.equal(carts, 1);
  assert.equal(auditEvents.at(-1), 'AUTH_GOOGLE_REGISTER');

  assert.ok((await invoke({})).data.accessToken);
  assert.equal(carts, 1);
  assert.equal(auditEvents.at(-1), 'AUTH_GOOGLE_LOGIN');

  account.googleSubject = null;
  account.passwordHash = hash;
  assert.equal((await invoke({})).data.next, 'link');
  await assert.rejects(invoke({ password: 'wrong' }), { statusCode: 401 });
  assert.equal(account.googleSubject, null);
  assert.equal(auditEvents.at(-1), 'AUTH_GOOGLE_LINK_FAILED');

  assert.ok((await invoke({ password: 'ExistingPass123' })).data.accessToken);
  assert.equal(account.googleSubject, claims.sub);
  assert.equal(auditEvents.at(-1), 'AUTH_GOOGLE_LINK');

  account.status = 'blocked';
  await assert.rejects(invoke({}), { statusCode: 403, message: 'Tài khoản đã bị khóa.' });
  assert.equal(auditEvents.at(-1), 'AUTH_GOOGLE_BLOCKED');

  account.status = 'active';
  account.role = 'admin';
  await assert.rejects(invoke({}), { statusCode: 403, message: 'Tài khoản không hỗ trợ đăng nhập Google.' });
  assert.equal(auditEvents.at(-1), 'AUTH_GOOGLE_BLOCKED');
});

test('Google-linked customer can set/change password via Google verification and admin email change unlinks Google', async (t) => {
  const previous = env.googleClientId;
  env.googleClientId = audience;
  t.after(() => { env.googleClientId = previous; });
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({
    keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'test', alg: 'RS256', use: 'sig' }]
  }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=60' } }));

  let revoked = 0;
  const user = {
    id: 77,
    fullName: 'Google Customer',
    email: 'test@gmail.com',
    role: 'customer',
    status: 'active',
    googleSubject: claims.sub,
    passwordHash: await bcrypt.hash('RandomInitialPass999', 4),
    save: async () => {},
    get: () => ({
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      status: user.status,
      googleSubject: user.googleSubject,
      passwordHash: user.passwordHash,
    }),
  };

  t.mock.method(sequelize, 'transaction', async (cb) => cb({ LOCK: { UPDATE: 'UPDATE' } }));
  t.mock.method(User, 'findByPk', async () => user);
  t.mock.method(User, 'findOne', async () => user);
  t.mock.method(RefreshToken, 'update', async () => { revoked++; return [1]; });
  t.mock.method(PasswordResetToken, 'update', async () => [1]);
  t.mock.method(AuditLog, 'create', async () => ({}));

  const makeRes = () => ({ clearCookie() {}, status(code) { this.code = code; return this; }, json(body) { return body; } });

  // Mismatched Google sub -> 403
  await assert.rejects(
    changePassword(
      { user, ip: '127.0.0.1', body: { googleCredential: sign({ sub: 'other-sub' }), newPassword: 'NewPassword123', confirmPassword: 'NewPassword123' } },
      makeRes(),
    ),
    { statusCode: 403 },
  );

  // Matching Google sub -> updates passwordHash and revokes refresh tokens
  const res = makeRes();
  const changed = await changePassword(
    { user, ip: '127.0.0.1', body: { googleCredential: sign(), newPassword: 'NewPassword123', confirmPassword: 'NewPassword123' } },
    res,
  );
  assert.equal(changed.success, true);
  assert.equal(await bcrypt.compare('NewPassword123', user.passwordHash), true);
  assert.equal(revoked, 1);

  // Admin changes customer email -> clears googleSubject, revokes tokens, exposes googleLinked: false
  const adminRes = makeRes();
  const updated = await putUsersById(
    { params: { id: '77' }, user: { id: 1, role: 'admin' }, ip: '127.0.0.1', body: { email: 'new.owner@gmail.com' } },
    adminRes,
  );
  assert.equal(user.googleSubject, null);
  assert.equal(updated.data.googleSubject, undefined);
  assert.equal(updated.data.googleLinked, false);
  assert.equal(revoked, 2);
});

test('Google signup step 2 validates phone with 422 and rejects duplicate phone with 409', async (t) => {
  const previous = env.googleClientId;
  env.googleClientId = audience;
  t.after(() => { env.googleClientId = previous; });
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({
    keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'test', alg: 'RS256', use: 'sig' }]
  }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=60' } }));

  t.mock.method(User, 'findOne', async ({ where }) => {
    if (where.phone) return { id: 88, phone: '0901234567' };
    return null;
  });

  const invoke = async (extra) => {
    const res = { set() {}, cookie() {}, status(code) { this.code = code; return this; }, json(body) { return body; } };
    return loginGoogle({ is: () => true, body: { credential: sign(), ...extra }, ip: '127.0.0.1' }, res);
  };

  await assert.rejects(invoke({ phone: 'abc', agreed: true }), { statusCode: 422 });
  await assert.rejects(invoke({ phone: '0901234567' }), { statusCode: 409 });
  await assert.rejects(invoke({ phone: '+84 901 234 567', agreed: true }), {
    statusCode: 409,
    message: 'Số điện thoại này đã được sử dụng.',
  });
});

test('Google login switch blocks authentication before token verification',async t=>{
  t.mock.method(Setting,'findAll',async()=>[{key:'integration_google',value:JSON.stringify({login:false,registration:true})}]);
  t.mock.method(AuditLog,'create',async()=>({}));
  t.mock.method(globalThis,'fetch',async()=>assert.fail('disabled Google called'));
  await assert.rejects(loginGoogle({is:()=>true,body:{credential:'test'},ip:'127.0.0.1'},{set(){}}),{statusCode:503});
});
