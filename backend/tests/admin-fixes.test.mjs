import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { sequelize } from '../src/config.js';
import { AuditLog, Cart, Category, Coupon, CouponUsage, Order, OrderDelivery, OrderItem, Product, ProductPackage, RefreshToken, SupportRequest, User } from '../src/models.js';
import { signAccessToken } from '../src/common/tokens.js';
import { escapeLike, parsePositiveId } from '../src/services/validation.js';
import { validateCouponFields } from '../src/services/coupons.js';
import { transitionOrder } from '../src/services/orders.js';
import { orderProfit } from '../src/modules/operations/admin.controller.js';

let server;
let base;
const admin = { id: 1, role: 'admin', adminPermissions: null, status: 'active' };
const token = () => signAccessToken(admin, 7, 'test-ver');

const request = async (route, { method = 'GET', body } = {}) => {
  const response = await fetch(base + route, {
    method,
    headers: {
      Authorization: `Bearer ${token()}`,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, data: await response.json() };
};

const mockAuth = (t) => {
  t.mock.method(RefreshToken, 'findOne', async () => ({
    id: 7,
    userId: 1,
    tokenHash: 'test-ver',
    expiresAt: new Date(Date.now() + 60000),
    revokedAt: null,
  }));
  t.mock.method(User, 'findByPk', async () => admin);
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

test('escapeLike escapes SQL wildcard characters and parsePositiveId rejects non-integer IDs', () => {
  assert.equal(escapeLike('100%_test\\x'), '100\\%\\_test\\\\x');
  assert.equal(parsePositiveId('42'), 42);
  assert.throws(() => parsePositiveId('1abc'), { statusCode: 422 });
  assert.throws(() => parsePositiveId('0'), { statusCode: 422 });
  assert.throws(() => parsePositiveId('-5'), { statusCode: 422 });
});

test('admin routes reject non-integer :id parameters with 422', async (t) => {
  mockAuth(t);
  const res = await request('/admin/orders/1abc', { method: 'GET' });
  assert.equal(res.status, 422);
});

test('validateCouponFields normalizes empty optional fields, clears maximumDiscount for FIXED_AMOUNT, rejects 0 discount', () => {
  const fixed = {
    discountType: 'FIXED_AMOUNT',
    discountValue: 50000,
    maximumDiscount: 10000,
    usageLimit: '',
    startDate: '',
    endDate: '',
  };
  validateCouponFields(fixed);
  assert.equal(fixed.maximumDiscount, null);
  assert.equal(fixed.usageLimit, null);
  assert.equal(fixed.startDate, null);
  assert.equal(fixed.endDate, null);

  assert.throws(() => validateCouponFields({ discountType: 'PERCENTAGE', discountValue: 0 }), { statusCode: 422 });
});

test('cancelling an order clears telegramPending to prevent stale new-order alerts', async (t) => {
  const tx = { LOCK: { UPDATE: 'UPDATE' } };
  t.mock.method(OrderItem, 'findAll', async () => []);
  const order = {
    id: 10,
    userId: 2,
    orderCode: 'HPQ10',
    orderStatus: 'pending',
    telegramPending: true,
    telegramNextAttemptAt: new Date(),
    async save() {},
  };
  // Notification.create is inside notifyOrder
  const { Notification } = await import('../src/models.js');
  t.mock.method(Notification, 'create', async () => ({}));
  await transitionOrder(order, 'cancelled', tx);
  assert.equal(order.orderStatus, 'cancelled');
  assert.equal(order.telegramPending, false);
  assert.equal(order.telegramNextAttemptAt, null);
});

test('PUT /admin/orders/:id allows empty optional customer fields when editing internalNote', async (t) => {
  mockAuth(t);
  const tx = { LOCK: { UPDATE: 'UPDATE' } };
  const order = {
    id: 15,
    orderCode: 'HP15',
    orderStatus: 'pending',
    customerName: 'Khách A',
    customerEmail: 'a.b@gmail.com',
    customerPhone: '0901234567',
    note: '',
    internalNote: '',
    items: [],
    async save() {},
  };
  t.mock.method(sequelize, 'transaction', async (cb) => cb(tx));
  t.mock.method(Order, 'findByPk', async () => order);
  t.mock.method(AuditLog, 'create', async () => ({}));

  const res = await request('/admin/orders/15', {
    method: 'PUT',
    body: {
      customerName: '',
      customerEmail: '',
      customerPhone: '',
      internalNote: 'Đã gọi xác nhận',
    },
  });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.equal(order.internalNote, 'Đã gọi xác nhận');
  assert.equal(order.customerEmail, 'a.b@gmail.com');
});

test('DELETE /admin/products/:id soft-deletes child packages alongside product', async (t) => {
  mockAuth(t);
  const tx = { LOCK: { UPDATE: 'UPDATE' } };
  let updatedChild = false;
  let destroyedChild = false;
  let destroyedProduct = false;

  t.mock.method(sequelize, 'transaction', async (cb) => cb(tx));
  t.mock.method(Product, 'findByPk', async () => ({
    id: 9,
    async destroy() { destroyedProduct = true; },
  }));
  t.mock.method(ProductPackage, 'findAll', async (opts) => {
    if (opts.where.productId === 9) return [{ id: 101 }];
    return [];
  });
  t.mock.method(ProductPackage, 'update', async (data) => {
    assert.equal(data.isActive, false);
    updatedChild = true;
    return [1];
  });
  t.mock.method(ProductPackage, 'destroy', async () => {
    destroyedChild = true;
    return 1;
  });
  t.mock.method(AuditLog, 'create', async () => ({}));

  const res = await request('/admin/products/9', { method: 'DELETE' });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.equal(updatedChild, true);
  assert.equal(destroyedChild, true);
  assert.equal(destroyedProduct, true);
});

test('GET /admin/categories returns active categories and orderProfit exposes single-item unitCost', async (t) => {
  mockAuth(t);
  t.mock.method(Category, 'findAll', async () => [{ id: 1, code: 'ai', name: 'AI', slug: 'ai', isActive: true }]);
  const res = await request('/admin/categories');
  assert.equal(res.status, 200);
  assert.equal(res.data.data[0].name, 'AI');

  const profit = orderProfit({
    id: 3,
    orderCode: 'HP3',
    completedAt: new Date(),
    total: 100000,
    extraCost: 5000,
    items: [{ unitCostSnapshot: 40000, quantity: 2 }],
  });
  assert.equal(profit.itemCount, 1);
  assert.equal(profit.unitCost, 40000);
  assert.equal(profit.profit, 15000);
});

test('PUT /admin/support-requests/:id avoids spurious notification when adminReply changes from null to empty', async (t) => {
  mockAuth(t);
  const tx = { LOCK: { UPDATE: 'UPDATE' } };
  let notifyCount = 0;
  const ticket = { id: 5, userId: 2, status: 'open', adminReply: null, async save() {} };
  const { Notification } = await import('../src/models.js');
  t.mock.method(sequelize, 'transaction', async (cb) => cb(tx));
  t.mock.method(SupportRequest, 'findByPk', async () => ticket);
  t.mock.method(Notification, 'create', async () => { notifyCount++; });
  t.mock.method(AuditLog, 'create', async () => ({}));

  const res = await request('/admin/support-requests/5', {
    method: 'PUT',
    body: { status: 'open', adminReply: '' },
  });
  assert.equal(res.status, 200);
  assert.equal(notifyCount, 0);
});

test('DELETE /admin/users/:id blocks deleting customers with history and permanently deletes clean customers', async (t) => {
  mockAuth(t);
  const tx = { LOCK: { UPDATE: 'UPDATE' } };
  let destroyedUser = false;
  let destroyedTokens = false;
  let destroyedCart = false;
  let auditAction = null;
  let orderCountValue = 1;

  const customer = {
    id: 55,
    fullName: 'Khách Test',
    email: 'khach.test@gmail.com',
    role: 'customer',
    status: 'active',
    async destroy() { destroyedUser = true; },
  };

  t.mock.method(sequelize, 'transaction', async (cb) => cb(tx));
  t.mock.method(User, 'findOne', async () => customer);
  t.mock.method(Order, 'count', async () => orderCountValue);
  t.mock.method(SupportRequest, 'count', async () => 0);
  t.mock.method(CouponUsage, 'count', async () => 0);
  t.mock.method(OrderDelivery, 'count', async () => 0);
  t.mock.method(RefreshToken, 'destroy', async () => { destroyedTokens = true; return 1; });
  t.mock.method(Cart, 'destroy', async () => { destroyedCart = true; return 1; });
  t.mock.method(AuditLog, 'create', async (entry) => { auditAction = entry.action; return {}; });

  // Customer with orders -> 409, not destroyed
  const blocked = await request('/admin/users/55', { method: 'DELETE' });
  assert.equal(blocked.status, 409);
  assert.equal(destroyedUser, false);

  // Customer without history -> 200, permanently deleted
  orderCountValue = 0;
  const ok = await request('/admin/users/55', { method: 'DELETE' });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.data.deleted, true);
  assert.equal(destroyedUser, true);
  assert.equal(destroyedTokens, true);
  assert.equal(destroyedCart, true);
  assert.equal(auditAction, 'USER_DELETED');
});
