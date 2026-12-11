import { sequelize } from '../../config.js';
import { Category, Order, OrderItem, Product, ProductPackage, User } from '../../models.js';
import { assertAvailableComponents, packageSnapshot } from '../../services/packageAvailability.js';
import { AppError } from '../../common/http.js';
import { numberValue } from '../../common/serializers.js';
import { validateMoney } from '../../services/validation.js';
import { notifyOrder } from '../../services/notifications.js';
import { orderInclude } from '../admin-shared.js';

export async function createAdminOrder(body, code) {
  return sequelize.transaction(async (transaction) => {
    const user = await User.findOne({ where: { id: body.userId, role: 'customer', status: 'active' }, transaction, lock:transaction.LOCK.UPDATE });
    if (!user) throw new AppError('Không tìm thấy khách hàng.', 404);
    const previous=await Order.findOne({where:{orderCode:code},include:orderInclude,transaction,lock:transaction.LOCK.UPDATE});
    if(previous){const item=previous.items?.[0];if(Number(previous.userId)!==Number(user.id)||Number(item?.packageId)!==Number(body.packageId)||Number(item?.quantity)!==Number(body.quantity||1))throw new AppError('Mã yêu cầu đã được dùng cho đơn khác.',409);return previous;}
    const pkg = await ProductPackage.findByPk(body.packageId, {
      include: [{ model: Product, as: 'product', required: true, where: { status: 'active' }, include: [{ model: Category, as: 'category', required: true, where: { isActive: true } }] }],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!pkg || !pkg.product || !pkg.isActive || pkg.product.status !== 'active') throw new AppError('Không tìm thấy gói sản phẩm.', 404);
    await assertAvailableComponents(pkg, transaction);
    const quantity = Math.max(1, Number(body.quantity || 1));
    const unitPrice = numberValue(pkg.salePrice);
    const subtotal = Math.round(unitPrice * quantity * 100) / 100;
    validateMoney(subtotal, 'subtotal');
    const discountAmount = numberValue(body.discountAmount);
    validateMoney(discountAmount, 'discountAmount');
    if (discountAmount > subtotal) throw new AppError('Mức giảm vượt quá giá trị đơn.', 422);
    const order = await Order.create({
      userId: user.id,
      orderCode: code,
      customerName: body.customerName || user.fullName,
      customerEmail: body.customerEmail || user.email,
      customerPhone: body.customerPhone || user.phone || 'Chưa cập nhật',
      note: body.note || '',
      subtotal,
      discountAmount,
      total: Math.round(Math.max(0, subtotal - discountAmount) * 100) / 100,
      orderStatus: body.orderStatus || 'pending',
      internalNote: body.internalNote || '',
    }, { transaction });
    await OrderItem.create({
      orderId: order.id,
      productId: pkg.product.id,
      packageId: pkg.id,
      productName: pkg.product.name,
      productSlug: pkg.product.slug,
      packageName: pkg.name,
      accountType: pkg.components?.length ? 'Combo nhiều sản phẩm' : pkg.accountType,
      components: pkg.components || [],
      ...packageSnapshot(pkg),
      unitPrice,
      quantity,
      lineTotal: subtotal,
    }, { transaction });
    await notifyOrder(order,'created',transaction);
    return Order.findByPk(order.id, { include: orderInclude, transaction });
  });
}
