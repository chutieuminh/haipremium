import test from "node:test";
import assert from "node:assert/strict";
import {
  Notification,
  Coupon,
  CouponUsage,
  OrderItem,
  Product,
  ProductPackage,
  RefreshToken,
  User,
} from "../src/models.js";
import { sequelize } from "../src/config.js";
import {
  canTransition,
  newOrderCode,
  transitionOrder,
} from "../src/services/orders.js";
import {
  findValidCoupon,
  validateCouponFields,
} from "../src/services/coupons.js";
import { pageParams, validatePackage } from "../src/services/validation.js";
import { serializeOrder } from "../src/common/serializers.js";
import { signAccessToken } from "../src/common/tokens.js";
import { calculateCoupon } from "../src/common/pricing.js";
import { authenticate } from "../src/middleware.js";

const tx = { LOCK: { UPDATE: "UPDATE" } };
test("order transitions exclude reopening cancelled or completed orders", () => {
  assert.equal(canTransition("pending", "processing"), true);
  assert.equal(canTransition("processing", "completed"), true);
  assert.equal(canTransition("pending", "completed"), false);
  assert.equal(canTransition("cancelled", "processing"), false);
  assert.equal(canTransition("completed", "cancelled"), false);
  assert.equal(canTransition("paid", "completed"), true);
});
test("cancellation releases coupons and notifies once without changing unlimited stock", async (t) => {
  let stock = 0,
    saves = 0,
    usage = 1,
    notices = 0;
  t.mock.method(Notification, "create", async (data, options) => {
    assert.equal(data.userId, 2);
    assert.equal(options.transaction, tx);
    notices++;
  });
  const coupon = { usedCount: 1, async save() {} };
  t.mock.method(OrderItem, "findAll", async () => [
    { packageId: 1, quantity: 2 },
  ]);
  t.mock.method(ProductPackage, "findByPk", async () => ({
    id: 1,
    components: [],
  }));
  t.mock.method(ProductPackage, "increment", async (_field, opts) => {
    stock += opts.by;
    assert.equal(opts.transaction, tx);
  });
  t.mock.method(Coupon, "findByPk", async () => coupon);
  t.mock.method(CouponUsage, "destroy", async () => {
    const result = usage;
    usage = 0;
    return result;
  });
  const order = {
    id: 1,
    userId: 2,
    orderCode: "HPQ1",
    couponId: 2,
    orderStatus: "processing",
    async save() {
      saves++;
    },
  };
  await transitionOrder(order, "cancelled", tx);
  await transitionOrder(order, "cancelled", tx);
  assert.equal(order.orderStatus, "cancelled");
  assert.equal(stock, 0);
  assert.equal(coupon.usedCount, 0);
  assert.equal(saves, 1);
  assert.equal(notices, 1);
  await assert.rejects(transitionOrder(order, "processing", tx), {
    statusCode: 422,
  });
});
test("manual delivery increments sold count once, without inventory", async (t) => {
  let sold = 0,
    notices = 0;
  t.mock.method(Notification, "create", async (data, options) => {
    assert.equal(data.userId, 2);
    assert.equal(options.transaction, tx);
    notices++;
  });
  t.mock.method(OrderItem, "findAll", async () => [
    { productId: 1, quantity: 3, durationSnapshot:'30 days', warrantyModeSnapshot:'none', async update(){} },
  ]);
  t.mock.method(Product, "increment", async (_field, opts) => {
    sold += opts.by;
  });
  const order = {
    id: 1,
    userId: 2,
    orderCode: "HPQ1",
    orderStatus: "processing",
    async save() {},
  };
  await assert.rejects(transitionOrder(order, "completed", tx), {
    statusCode: 422,
  });
  await transitionOrder(order, "completed", tx, { allowCompletion: true });
  await transitionOrder(order, "completed", tx, { allowCompletion: true });
  assert.equal(sold, 3);
  assert.equal(notices, 1);
  assert.equal(order.orderStatus, "completed");
  assert.ok(order.completedAt instanceof Date);
});
test("coupon validation rejects impossible discount and dates and keeps date-only end inclusive", () => {
  assert.throws(
    () =>
      validateCouponFields({ discountType: "PERCENTAGE", discountValue: 101 }),
    { statusCode: 422 },
  );
  assert.throws(
    () =>
      validateCouponFields({
        discountType: "FIXED_AMOUNT",
        discountValue: 1,
        startDate: "2026-12-20",
        endDate: "2026-12-01",
      }),
    { statusCode: 422 },
  );
  const data = {
    discountType: "PERCENTAGE",
    discountValue: 10,
    endDate: "2026-12-10",
  };
  validateCouponFields(data);
  assert.equal(data.endDate, "2026-12-10T23:59:59.999+07:00");
  assert.equal(
    calculateCoupon(
      {
        discountType: "PERCENTAGE",
        discountValue: 10,
        maximumDiscount: "0.00",
      },
      1000,
    ),
    100,
  );
});
test("coupon uses locking reads inside order transaction", async (t) => {
  t.mock.method(Coupon, "findOne", async (options) => {
    assert.equal(options.lock, tx.LOCK.UPDATE);
    return {
      id: 1,
      minimumOrderValue: 0,
      usageLimit: 10,
      usedCount: 0,
      usageLimitPerUser: 1,
    };
  });
  t.mock.method(CouponUsage, "findAll", async (options) => {
    assert.equal(options.lock, tx.LOCK.UPDATE);
    return [{ id: 1 }];
  });
  await assert.rejects(findValidCoupon("TEST", 1000, 2, tx), {
    statusCode: 422,
  });
});
test("order code collision sample: 1000 codes unique", () => {
  const codes = Array.from({ length: 1000 }, newOrderCode);
  assert.equal(new Set(codes).size, codes.length);
  assert.ok(codes.every((c) => /^HP\d{8}[0-9A-F]{20}$/.test(c)));
});
test("customer serialization omits internal note and delivery references", () => {
  const plain = {
    id: 1,
    internalNote: "private",
    user: { id: 2 },
    orderStatus: "completed",
    items: [{ deliveries: [{ id: 9 }], unitPrice: 1, lineTotal: 1 }],
  };
  const out = serializeOrder(plain, {
    customer: true,
    includeDeliveries: false,
  });
  assert.equal(out.internalNote, undefined);
  assert.equal(out.user, undefined);
  assert.equal(out.items[0].deliveries, undefined);
  assert.equal(serializeOrder(plain).internalNote, "private");
});
test("invalid pagination/stock/prices rejected", () => {
  for (const query of [{ page: "x" }, { limit: 101 }, { page: 1.5 }])
    assert.throws(() => pageParams(query), { statusCode: 422 });
  const pkg = {
    name: "Test",
    duration: "1m",
    salePrice: 100,
    originalPrice: 200,
    stock: 1,
  };
  assert.doesNotThrow(() => validatePackage(pkg));
  assert.throws(() => validatePackage({ ...pkg, stock: -1 }), {
    statusCode: 422,
  });
  assert.throws(() => validatePackage({ ...pkg, originalPrice: 50 }), {
    statusCode: 422,
  });
});
test("access token revoked or rotated is rejected, database failures remain server errors", async (t) => {
  const user = { id: 1, role: "customer", status: "active" };
  const token = signAccessToken(user, 4, "version-a");
  const req = { headers: { authorization: "Bearer " + token } };
  const res = { set() {} };
  const session = t.mock.method(RefreshToken, "findOne", async () => ({
    tokenHash: "version-b",
    expiresAt: new Date(Date.now() + 10000),
  }));
  t.mock.method(User, "findByPk", async () => user);
  let result;
  await authenticate(req, res, (e) => (result = e));
  assert.equal(result.statusCode, 401);
  session.mock.mockImplementation(async () => {
    throw new Error("database failure");
  });
  await authenticate(req, res, (e) => (result = e));
  assert.equal(result.message, "database failure");
  session.mock.mockImplementation(async () => ({
    tokenHash: "version-a",
    expiresAt: new Date(Date.now() + 10000),
  }));
  await authenticate(req, res, (e) => (result = e));
  assert.equal(result, undefined);
  assert.equal(req.user, user);
});
test.after(async () => {
  await sequelize.close();
});
