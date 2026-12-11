import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import app from '../src/app.js';
import { sequelize } from '../src/config.js';
import { AuditLog, Cart, RefreshToken, Setting, User } from '../src/models.js';
import { signAccessToken } from '../src/common/tokens.js';
import { buildFieldChanges } from '../src/common/audit.js';
import { invalidateSystemControlsCache } from '../src/services/systemControls.js';
import {
  ADMIN_PERMISSION_KEYS,
  getUserPermissions,
  hasAdminPermission,
  isSuperAdmin,
  sanitizeAdminPermissions,
} from '../src/common/permissions.js';

let server;
let base;

const request = async (route, { method = 'GET', body, actor, headers = {} } = {}) => {
  const bearer = actor ? signAccessToken(actor, 9, 'rbac-ver') : null;
  const response = await fetch(base + route, {
    method,
    headers: {
      ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, data: await response.json() };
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

test('permissions helpers treat null adminPermissions as Super Admin and sanitize sub-admin keys', () => {
  const superAdmin = { id: 1, role: 'admin', adminPermissions: null };
  const subAdmin = { id: 2, role: 'admin', adminPermissions: ['orders', 'support', 'invalid_key', 'orders'] };
  const customer = { id: 3, role: 'customer', adminPermissions: null };

  assert.equal(isSuperAdmin(superAdmin), true);
  assert.equal(isSuperAdmin(subAdmin), false);
  assert.equal(isSuperAdmin(customer), false);

  assert.deepEqual(getUserPermissions(superAdmin), ADMIN_PERMISSION_KEYS);
  assert.deepEqual(sanitizeAdminPermissions(['orders', 'support', 'bogus', 'orders']), ['orders', 'support']);
  assert.equal(hasAdminPermission(subAdmin, 'orders'), true);
  assert.equal(hasAdminPermission(subAdmin, 'finance'), false);
  assert.equal(hasAdminPermission(superAdmin, 'finance'), true);
});

test('sub-admin is blocked from unauthorized endpoints and /admin/admins with 403', async (t) => {
  const subAdmin = { id: 20, role: 'admin', status: 'active', email: 'staff@shop.vn', adminPermissions: ['orders', 'support'] };
  t.mock.method(RefreshToken, 'findOne', async () => ({
    id: 9,
    userId: subAdmin.id,
    tokenHash: 'rbac-ver',
    expiresAt: new Date(Date.now() + 60_000),
    revokedAt: null,
  }));
  t.mock.method(User, 'findByPk', async () => subAdmin);

  const financeBlocked = await request('/admin/finance', { actor: subAdmin });
  assert.equal(financeBlocked.status, 403);

  const settingsBlocked = await request('/admin/settings', { actor: subAdmin });
  assert.equal(settingsBlocked.status, 403);

  const adminsBlocked = await request('/admin/admins', { actor: subAdmin });
  assert.equal(adminsBlocked.status, 403);

  // Order update for cost fields requires finance or orders — subAdmin HAS orders, so try with support-only admin:
  const supportOnly = { id: 21, role: 'admin', status: 'active', email: 'cs@shop.vn', adminPermissions: ['support'] };
  t.mock.method(RefreshToken, 'findOne', async () => ({
    id: 9,
    userId: supportOnly.id,
    tokenHash: 'rbac-ver',
    expiresAt: new Date(Date.now() + 60_000),
    revokedAt: null,
  }));
  t.mock.method(User, 'findByPk', async () => supportOnly);
  const orderPutBlocked = await request('/admin/orders/10', {
    method: 'PUT',
    actor: supportOnly,
    body: { internalNote: 'nope' },
  });
  assert.equal(orderPutBlocked.status, 403);
});

test('Super Admin can promote customer, update sub-admin permissions, revoke admin with Step-Up password, and cannot demote self or last Super Admin', async (t) => {
  const superPass = 'SuperSecretPass123';
  const superAdmin = {
    id: 1,
    fullName: 'Owner',
    email: 'owner@shop.vn',
    role: 'admin',
    status: 'active',
    passwordHash: await bcrypt.hash(superPass, 4),
    adminPermissions: null,
    async save() {},
    get() { return { ...this }; },
  };
  const targetCustomer = {
    id: 50,
    fullName: 'Nhân viên A',
    email: 'nva@shop.vn',
    phone: '0909000111',
    role: 'customer',
    status: 'active',
    googleSubject: 'google-sub-50',
    adminPermissions: null,
    async save() {},
    get() { return { ...this }; },
  };
  let revokedCount = 0;
  const audits = [];

  t.mock.method(RefreshToken, 'findOne', async () => ({
    id: 9,
    userId: superAdmin.id,
    tokenHash: 'rbac-ver',
    expiresAt: new Date(Date.now() + 60_000),
    revokedAt: null,
  }));
  t.mock.method(sequelize, 'transaction', async (cb) => cb({ LOCK: { UPDATE: 'UPDATE' } }));
  t.mock.method(User, 'findByPk', async (id) => (Number(id) === 1 ? superAdmin : Number(id) === 50 ? targetCustomer : null));
  t.mock.method(User, 'findOne', async ({ where }) => {
    if (where.id === 1 && where.role === 'admin') return superAdmin;
    if (where.id === 50 && where.role === 'admin' && targetCustomer.role === 'admin') return targetCustomer;
    return null;
  });
  t.mock.method(User, 'count', async () => 1);
  t.mock.method(Cart, 'create', async () => ({}));
  t.mock.method(Setting, 'destroy', async () => 0);
  t.mock.method(RefreshToken, 'update', async () => { revokedCount++; return [1]; });
  t.mock.method(AuditLog, 'create', async (entry) => { audits.push(entry.action); return {}; });

  // Promoting with empty permissions -> 422
  const emptyPerms = await request('/admin/admins', {
    method: 'POST',
    actor: superAdmin,
    body: { promoteUserId: 50, isSuperAdmin: false, adminPermissions: [] },
  });
  assert.equal(emptyPerms.status, 422);

  const noConfirmation = await request('/admin/admins', { method: 'POST', actor: superAdmin, body: { promoteUserId: 50, adminPermissions: ['orders'] } });
  assert.equal(noConfirmation.status, 422);
  const noGooglePassword = await request('/admin/admins', { method: 'POST', actor: superAdmin, body: { promoteUserId: 50, adminPermissions: ['orders'], superAdminPassword: superPass } });
  assert.equal(noGooglePassword.status, 422);
  assert.equal(targetCustomer.role, 'customer');

  // Promoting customer -> 201, clears googleSubject, revokes tokens
  const promoted = await request('/admin/admins', {
    method: 'POST',
    actor: superAdmin,
    body: { promoteUserId: 50, isSuperAdmin: false, adminPermissions: ['orders', 'services'], password: 'NewPassword123', superAdminPassword: superPass },
  });
  assert.equal(promoted.status, 201, JSON.stringify(promoted.data));
  assert.equal(targetCustomer.role, 'admin');
  assert.equal(targetCustomer.googleSubject, null);
  assert.deepEqual(targetCustomer.adminPermissions, ['orders', 'services']);
  assert.equal(revokedCount, 1);
  assert.equal(audits.at(-1), 'ADMIN_PROMOTED');

  // Cannot self-demote or self-revoke -> 409
  const selfDemote = await request('/admin/admins/1', {
    method: 'PUT',
    actor: superAdmin,
    body: { isSuperAdmin: false, adminPermissions: ['orders'] },
  });
  assert.equal(selfDemote.status, 409);

  const selfRevoke = await request('/admin/admins/1', {
    method: 'DELETE',
    actor: superAdmin,
  });
  assert.equal(selfRevoke.status, 409);

  // Update sub-admin permissions -> 200
  const updated = await request('/admin/admins/50', {
    method: 'PUT',
    actor: superAdmin,
    body: { isSuperAdmin: false, adminPermissions: ['orders', 'support'], superAdminPassword: superPass },
  });
  assert.equal(updated.status, 200, JSON.stringify(updated.data));
  assert.deepEqual(updated.data.data.adminPermissions, ['orders', 'support']);
  assert.equal(audits.at(-1), 'ADMIN_UPDATED');

  // Revoking without Step-Up password -> 422; wrong password -> 401; valid password -> 200
  const revokeMissing = await request('/admin/admins/50', {
    method: 'DELETE',
    actor: superAdmin,
  });
  assert.equal(revokeMissing.status, 422);

  const revokeWrong = await request('/admin/admins/50', {
    method: 'DELETE',
    actor: superAdmin,
    headers: { 'X-Admin-Password': 'WrongPassword!' },
  });
  assert.equal(revokeWrong.status, 422);
  assert.equal(audits.at(-1), 'ADMIN_STEPUP_FAILED');

  const revoked = await request('/admin/admins/50', {
    method: 'DELETE',
    actor: superAdmin,
    headers: { 'X-Admin-Password': superPass },
  });
  assert.equal(revoked.status, 200, JSON.stringify(revoked.data));
  assert.equal(targetCustomer.role, 'customer');
  assert.equal(targetCustomer.adminPermissions, null);
  assert.equal(revokedCount, 3);
  assert.equal(audits.at(-1), 'ADMIN_REVOKED');

  // Admin email is locked on update -> 403 and email preserved
  const emailBlocked = await request('/admin/admins/1', {
    method: 'PUT',
    actor: superAdmin,
    body: { email: 'new.owner@shop.vn' },
  });
  assert.equal(emailBlocked.status, 403);
  assert.equal(superAdmin.email, 'owner@shop.vn');
});

test('Super Admin global session panic kick and emergency switches enforce maintenance & registration lock', async (t) => {
  invalidateSystemControlsCache();
  const superPass = 'SuperSecretPass123';
  const superAdmin = {
    id: 101,
    fullName: 'Owner',
    email: 'owner@shop.vn',
    role: 'admin',
    status: 'active',
    passwordHash: await bcrypt.hash(superPass, 4),
    adminPermissions: null,
  };
  const subAdmin = {
    id: 22,
    fullName: 'Nhân viên B',
    email: 'staff.b@shop.vn',
    role: 'admin',
    status: 'active',
    adminPermissions: ['orders'],
  };
  const customer = {
    id: 33,
    fullName: 'Khách C',
    email: 'khach.c@gmail.com',
    role: 'customer',
    status: 'active',
  };

  const settingStore = new Map();
  let kickedAll = 0;

  t.mock.method(sequelize, 'transaction', async (cb) => cb({ LOCK: { UPDATE: 'UPDATE' } }));
  t.mock.method(RefreshToken, 'findOne', async ({ where }) => ({
    id: 9,
    userId: where.userId,
    tokenHash: 'rbac-ver',
    expiresAt: new Date(Date.now() + 60_000),
    revokedAt: null,
  }));
  t.mock.method(RefreshToken, 'findAll', async () => [
    { id: 9, userId: 101, createdAt: new Date(), updatedAt: new Date(), expiresAt: new Date(Date.now() + 3600_000) },
    { id: 15, userId: 22, createdAt: new Date(), updatedAt: new Date(), expiresAt: new Date(Date.now() + 3600_000) },
  ]);
  t.mock.method(RefreshToken, 'update', async () => { kickedAll++; return [1]; });
  t.mock.method(User, 'findByPk', async (id) => (Number(id) === 101 ? superAdmin : Number(id) === 22 ? subAdmin : customer));
  t.mock.method(User, 'findAll', async options => [superAdmin, subAdmin].map(user => Object.fromEntries(options.attributes.map(key => [key, user[key]]))));
  t.mock.method(Setting, 'findAll', async () =>
    [...settingStore.entries()].map(([key, value]) => ({ key, value })),
  );
  t.mock.method(Setting, 'upsert', async (item) => {
    settingStore.set(item.key, item.value);
    return [item, true];
  });
  t.mock.method(AuditLog, 'create', async () => ({}));

  // List global admin sessions
  const sessionsRes = await request('/admin/admins/sessions', { actor: superAdmin });
  assert.equal(sessionsRes.status, 200);
  assert.equal(sessionsRes.data.pagination.summary.subAdminSessions, 1);

  // Panic kick all sub-admin sessions requires Step-Up password
  const kickNoPass = await request('/admin/admins/sessions/revoke-all', {
    method: 'POST',
    actor: superAdmin,
    body: {},
  });
  assert.equal(kickNoPass.status, 422);

  const kickOk = await request('/admin/admins/sessions/revoke-all', {
    method: 'POST',
    actor: superAdmin,
    body: { superAdminPassword: superPass },
  });
  assert.equal(kickOk.status, 200);
  assert.equal(kickedAll, 1);

  // Enable emergency switches (requires Step-Up password)
  const emergNoPass = await request('/admin/emergency', {
    method: 'PUT',
    actor: superAdmin,
    body: { maintenanceMode: true, registrationLocked: true },
  });
  assert.equal(emergNoPass.status, 422);

  const emergOn = await request('/admin/emergency', {
    method: 'PUT',
    actor: superAdmin,
    body: {
      maintenanceMode: true,
      maintenanceMessage: 'Đang nâng cấp server 10 phút.',
      registrationLocked: true,
      superAdminPassword: superPass,
    },
  });
  assert.equal(emergOn.status, 200);
  assert.equal(emergOn.data.data.maintenanceMode, true);
  assert.equal(emergOn.data.data.registrationLocked, true);

  // Registration is now blocked with 503
  const regBlocked = await request('/auth/register', {
    method: 'POST',
    body: {
      fullName: 'New User',
      email: 'new.user@gmail.com',
      phone: '0901234567',
      password: 'Password123',
      confirmPassword: 'Password123',
    },
  });
  assert.equal(regBlocked.status, 503);

  // Customer mutating request during maintenance is blocked with 503
  const custCartBlocked = await request('/cart/items', {
    method: 'POST',
    actor: customer,
    body: { packageId: 1, quantity: 1 },
  });
  assert.equal(custCartBlocked.status, 503);
  assert.match(custCartBlocked.data.message, /nâng cấp server/i);

  invalidateSystemControlsCache();
});

test('audit diff helper strips secrets and GET /admin/audit-logs supports actor, entity, scope and date filters', async (t) => {
  const diff = buildFieldChanges(
    { name: 'Old', basePrice: 100000, passwordHash: 'oldhash', unchanged: 'same' },
    { name: 'New', basePrice: 150000, passwordHash: 'newhash', unchanged: 'same' },
  );
  assert.deepEqual(diff, {
    name: { from: 'Old', to: 'New' },
    basePrice: { from: 100000, to: 150000 },
  });

  const superAdmin = {
    id: 1,
    fullName: 'Audit Super',
    email: 'audit-super@test.local',
    role: 'admin',
    adminPermissions: null,
    status: 'active',
  };
  const subAdmin = {
    id: 2,
    fullName: 'Audit Sub',
    email: 'audit-sub@test.local',
    role: 'admin',
    adminPermissions: ['users', 'settings', 'audit'],
    status: 'active',
  };
  const customer = {
    id: 3,
    fullName: 'Audit Cust',
    email: 'audit-cust@test.local',
    phone: null,
    role: 'customer',
    status: 'active',
    internalNote: null,
    googleSubject: null,
    async save() { return this; },
  };

  const recordedAudits = [];
  const settingStore = new Map([['site_name', { key: 'site_name', value: 'Old Site', type: 'text' }]]);
  let lastAuditQuery = null;

  t.mock.method(sequelize, 'transaction', async (cb) => cb({ LOCK: { UPDATE: 'UPDATE' } }));
  t.mock.method(RefreshToken, 'findOne', async ({ where }) => ({
    id: 9,
    userId: where.userId,
    tokenHash: 'rbac-ver',
    revokedAt: null,
    expiresAt: new Date(Date.now() + 60000),
  }));
  t.mock.method(RefreshToken, 'update', async () => [0]);
  t.mock.method(User, 'findByPk', async (id) => [superAdmin, subAdmin, customer].find((u) => u.id === Number(id)) || null);
  t.mock.method(User, 'findOne', async ({ where }) => {
    if (where?.id && where?.role === 'customer') return Number(where.id) === customer.id ? customer : null;
    return null;
  });
  t.mock.method(User, 'findAll', async () => [superAdmin, subAdmin]);
  t.mock.method(Setting, 'findOne', async ({ where }) => settingStore.get(where.key) || null);
  t.mock.method(Setting, 'upsert', async (item) => {
    settingStore.set(item.key, item);
    return [item, true];
  });
  t.mock.method(AuditLog, 'create', async (entry) => {
    const actor = [superAdmin, subAdmin, customer].find((u) => u.id === Number(entry.actorUserId)) || null;
    const saved = { id: recordedAudits.length + 1, ...entry, actor, createdAt: new Date() };
    recordedAudits.push(saved);
    return saved;
  });
  t.mock.method(AuditLog, 'findAndCountAll', async (opts) => {
    lastAuditQuery = opts;
    return { rows: [...recordedAudits].reverse(), count: recordedAudits.length };
  });

  // Sub-admin updates customer name & internal note -> records exact before/after changes
  const updateCust = await request(`/admin/users/${customer.id}`, {
    method: 'PUT',
    actor: subAdmin,
    body: { fullName: 'Audit Cust Renamed', internalNote: 'VIP customer' },
  });
  assert.equal(updateCust.status, 200);

  const custAudit = recordedAudits.find((r) => r.action === 'USER_UPDATED_BY_ADMIN');
  assert.ok(custAudit);
  assert.equal(custAudit.actorUserId, subAdmin.id);
  assert.deepEqual(custAudit.metadata.changes.fullName, { from: 'Audit Cust', to: 'Audit Cust Renamed' });
  assert.deepEqual(custAudit.metadata.changes.internalNote, { from: null, to: 'VIP customer' });

  // Super admin updates website settings -> records exact before/after changes
  const updateSettings = await request('/admin/settings', {
    method: 'PUT',
    actor: superAdmin,
    body: { site_name: 'Hải Premium Pro' },
  });
  assert.equal(updateSettings.status, 200);

  const settingAudit = recordedAudits.find((r) => r.action === 'SETTINGS_UPDATED');
  assert.ok(settingAudit);
  assert.deepEqual(settingAudit.metadata.changes.site_name, { from: 'Old Site', to: 'Hải Premium Pro' });

  // GET /admin/audit-logs with filters builds where clauses, serializes actor.isSuperAdmin and returns actors list
  const filtered = await request(
    `/admin/audit-logs?scope=admin&actorId=${subAdmin.id}&entityType=User&from=2026-01-01&to=2026-12-31&q=audit`,
    { actor: superAdmin },
  );
  assert.equal(filtered.status, 200);
  assert.equal(filtered.data.data.length, 2);
  assert.equal(filtered.data.data[0].actor.isSuperAdmin, true);
  assert.equal(filtered.data.data[1].actor.isSuperAdmin, false);
  assert.equal(filtered.data.pagination.actors.length, 2);
  assert.equal(filtered.data.pagination.actors[0].isSuperAdmin, true);
  assert.equal(filtered.data.pagination.actors[1].isSuperAdmin, false);
  assert.ok(lastAuditQuery?.where);

  // Invalid date format or inverted date range returns 422
  const badDate = await request('/admin/audit-logs?from=2026-99-99', { actor: superAdmin });
  assert.equal(badDate.status, 422);
  const invertedDates = await request('/admin/audit-logs?from=2026-12-10&to=2026-12-01', { actor: superAdmin });
  assert.equal(invertedDates.status, 422);
});

test('permissions fail closed when adminPermissions is missing', () => {
  const incomplete = { role: 'admin' };
  assert.equal(isSuperAdmin(incomplete), false);
  assert.equal(hasAdminPermission(incomplete, 'finance'), false);
});

test('orders-only staff cannot change costs or read another customer support attachment', async t => {
  const actor = { id: 71, role: 'admin', status: 'active', adminPermissions: ['orders'] };
  t.mock.method(RefreshToken, 'findOne', async () => ({
    id: 9, userId: actor.id, tokenHash: 'rbac-ver', expiresAt: new Date(Date.now() + 60000),
  }));
  t.mock.method(User, 'findByPk', async () => actor);
  t.mock.method(sequelize, 'transaction', async () => assert.fail('Unauthorized update must not enter transaction'));
  const cost = await request('/admin/orders/10', { method: 'PUT', actor, body: { extraCost: 10 } });
  assert.equal(cost.status, 403);
  const { SupportRequest } = await import('../src/models.js');
  t.mock.method(SupportRequest, 'findOne', async ({ where }) => {
    assert.equal(where.userId, actor.id);
    return null;
  });
  assert.equal((await request('/support-requests/9/attachments/7', { actor })).status, 404);
});

test('order serializer removes all cost fields for admins without finance', async () => {
  const { serializeOrder } = await import('../src/common/serializers.js');
  const order = { id: 1, extraCost: 200, items: [{ unitCostSnapshot: 100, package: { id: 5, costPrice: 100, salePrice: 200 } }] };
  const safe = serializeOrder(order, { includeFinancials: false });
  assert.equal(safe.extraCost, undefined);
  assert.equal(safe.items[0].unitCostSnapshot, undefined);
  assert.equal(safe.items[0].package.costPrice, undefined);
  assert.equal(safe.items[0].package.salePrice, 200);
});

test('emergency control reads fail closed on database error', async t => {
  const { getSystemControls } = await import('../src/services/systemControls.js');
  invalidateSystemControlsCache();
  t.mock.method(Setting, 'findAll', async () => { throw Error('offline'); });
  await assert.rejects(getSystemControls(), { statusCode: 503 });
  await assert.rejects(getSystemControls({ fresh: true }), { statusCode: 503 });
});

test('new system management routes are Super Admin only', async t => {
  const actor={id:96,role:'admin',status:'active',adminPermissions:['settings','audit']};
  t.mock.method(RefreshToken,'findOne',async()=>({id:9,userId:actor.id,tokenHash:'rbac-ver',expiresAt:new Date(Date.now()+60000)}));
  t.mock.method(User,'findByPk',async()=>actor);
  for(const route of ['/admin/system/health','/admin/system/backups','/admin/system/integrations']){
    assert.equal((await request(route,{actor})).status,403,route);
  }
  assert.equal((await request('/admin/system/backups',{method:'POST',actor,body:{}})).status,403);
  assert.equal((await request('/admin/system/backups/example.hpbackup/decrypt',{method:'POST',actor,body:{}})).status,403);
  for(const [method,route] of [['PUT','/admin/system/integrations/google'],['POST','/admin/system/integrations/telegram/send-test'],['POST','/admin/system/integrations/telegram/retry/1']])assert.equal((await request(route,{method,actor,body:{}})).status,403);
});
