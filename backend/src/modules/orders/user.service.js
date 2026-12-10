import { sequelize } from '../../config.js';
import { Cart, CartItem, Category, CouponUsage, Order, OrderItem, Product, ProductPackage } from '../../models.js';
import { AppError, calculateCoupon } from '../../utils.js';
import { assertCheckoutSnapshot, assertReplay } from '../../services/checkout.js';
import { validateMoney } from '../../services/validation.js';
import { findValidCoupon } from '../../services/coupons.js';
import { notifyOrder } from '../../services/notifications.js';
import { cartInclude, serializeCart, orderInclude } from '../user-shared.js';

export async function createCustomerOrder(userId, body, code) {
  return sequelize.transaction(async (transaction) => {
    const [selection] = await Cart.findOrCreate({ where: { userId: userId }, defaults: { userId: userId }, transaction });
    await Cart.findByPk(selection.id, { transaction, lock: transaction.LOCK.UPDATE });
    const previous = await Order.findOne({ where: { orderCode: code, userId: userId }, include: [{ model: OrderItem, as: 'items' }], transaction, lock: transaction.LOCK.UPDATE });
    if (previous) { assertReplay(previous, body); return { order: previous, replay: true }; }
    const cart = await Cart.findByPk(selection.id, { include: cartInclude, transaction, lock: transaction.LOCK.UPDATE });
    const cartItems = serializeCart(cart);
    if (cartItems.length !== 1) throw new AppError('Vui lòng chọn đúng một gói còn khả dụng.', 422);

    const lockedPackages = [];
    let subtotal = 0;
    for (const item of cartItems) {
      const pkg = await ProductPackage.findByPk(item.packageId, {
        include: [{ model: Product, as: 'product', required: true, where: { status: 'active' }, include: [{ model: Category, as: 'category', required: true, where: { isActive: true } }] }],
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!pkg || !pkg.isActive || !pkg.product || pkg.product.status !== 'active') throw new AppError(`Gói ${item.packageLabel} không còn khả dụng.`, 422);
      subtotal += Number(pkg.salePrice) * item.quantity;
      lockedPackages.push({ pkg, quantity: item.quantity });
    }

    subtotal = Math.round(subtotal * 100) / 100;
    validateMoney(subtotal, 'subtotal');
    const coupon = await findValidCoupon(body.couponCode, subtotal, userId, transaction);
    const discountAmount = calculateCoupon(coupon, subtotal);
    assertCheckoutSnapshot(cartItems[0], Number(lockedPackages[0].pkg.salePrice), discountAmount, body);
    const order = await Order.create({
      orderCode: code,
      userId: userId,
      customerName: body.customerName,
      customerEmail: body.customerEmail,
      customerPhone: body.customerPhone,
      note: body.note || null,
      couponId: coupon?.id || null,
      subtotal,
      discountAmount,
      total: Math.round((subtotal - discountAmount) * 100) / 100,
      orderStatus: 'pending',
    }, { transaction });

    for (const { pkg, quantity } of lockedPackages) {
      await OrderItem.create({
        orderId: order.id,
        productId: pkg.product.id,
        packageId: pkg.id,
        productName: pkg.product.name,
        productSlug: pkg.product.slug,
        packageName: pkg.name,
        accountType: pkg.components?.length ? 'Combo nhiều sản phẩm' : pkg.accountType,
        components: pkg.components || [],
        unitPrice: pkg.salePrice,
        quantity,
        lineTotal: Math.round(Number(pkg.salePrice) * quantity * 100) / 100,
      }, { transaction });
    }

    if (coupon) {
      await CouponUsage.create({ couponId: coupon.id, userId: userId, orderId: order.id, discountAmount }, { transaction });
      coupon.usedCount += 1;
      await coupon.save({ transaction });
    }
    await CartItem.destroy({ where: { cartId: cart.id }, transaction });
    await notifyOrder(order,'created',transaction);
    const fresh = await Order.findByPk(order.id, { include: orderInclude, transaction });
    return { order: fresh, replay: false };
  });
}
