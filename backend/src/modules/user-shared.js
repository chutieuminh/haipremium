import { sequelize } from "../config.js";
import { Cart, CartItem, Category, OrderItem, Product, ProductPackage, User } from "../models.js";

import { numberValue } from '../common/serializers.js';
import { packageDisplayLabel } from '../common/serializers.js';

export const productInclude = [
  { model: Category, as: 'category', attributes: ['id', 'code', 'name', 'slug'] },
  { model: ProductPackage, as: 'packages', required: false, where: { isActive: true } },
];

export const cartInclude = [{
  model: CartItem,
  as: 'items',
  include: [{
    model: ProductPackage,
    as: 'package',
    include: [{ model: Product, as: 'product', include: [{ model: Category, as: 'category' }] }],
  }],
}];

export const serializeCart = (cart) => {
  const plain = cart.get({ plain: true });
  return (plain.items || []).map((item) => {
    const pkg = item.package;
    const product = pkg?.product;
    if (!pkg || !product || !pkg.isActive || product.status !== 'active' || product.category?.isActive === false) return null;
    return {
      id: item.id,
      key: `db-${item.id}`,
      productId: product.id,
      slug: product.slug,
      name: product.name,
      logo: product.logo,
      packageId: pkg.id,
      packageLabel: packageDisplayLabel(pkg,product.name),
      accountType: pkg.components?.length ? 'Combo nhiều sản phẩm' : pkg.accountType,
      components: pkg.components || [],
      price: numberValue(pkg.salePrice),
      quantity: item.quantity,
    };
  }).filter(Boolean);
};

export const getCart = async (userId, transaction) => {
  const [cart] = await Cart.findOrCreate({ where: { userId }, defaults: { userId }, transaction });
  return Cart.findByPk(cart.id, { include: cartInclude, transaction });
};

export const editSelection = async (userId, action) => sequelize.transaction(async transaction => {
  const [cart] = await Cart.findOrCreate({ where: { userId }, defaults: { userId }, transaction });
  await Cart.findByPk(cart.id, { transaction, lock: transaction.LOCK.UPDATE });
  await action(cart, transaction);
  return serializeCart(await Cart.findByPk(cart.id, { include: cartInclude, transaction, lock: transaction.LOCK.UPDATE }));
});

export const orderInclude = [
  { model: User, as: 'user', attributes: ['id', 'fullName', 'email', 'phone'] },
  { model: OrderItem, as: 'items', include: [
    { model: Product, as: 'product', paranoid: false, include: productInclude },
    { model: ProductPackage, as: 'package', paranoid: false },

  ] },
];
