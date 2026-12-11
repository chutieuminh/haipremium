import { assertAvailableComponents } from '../../services/packageAvailability.js';
import { Op } from 'sequelize';
import { sequelize } from "../../config.js";
import { Cart, CartItem, Category, Product, ProductPackage } from "../../models.js";

import { AppError, success } from '../../common/http.js';

import { cartInclude, serializeCart, getCart, editSelection } from "../user-shared.js";

export const handleGetCart = async (req, res) => {
  const cart = await getCart(req.user.id);
  return success(res, serializeCart(cart));
};

export const handlePostCartItems = async (req, res) => {
  const quantity = Number(req.body.quantity || 1);
  const data = await sequelize.transaction(async transaction => {
    const [cart] = await Cart.findOrCreate({ where: { userId: req.user.id }, defaults: { userId: req.user.id }, transaction });
    await Cart.findByPk(cart.id, { transaction, lock: transaction.LOCK.UPDATE });
    const pkg = await ProductPackage.findOne({ where: { id: req.body.packageId, isActive: true }, include: [{ model: Product, as: 'product', where: { status: 'active' }, include: [{ model: Category, as: 'category', required: true, where: { isActive: true } }] }], transaction });
    if (!pkg) throw new AppError('Gói sản phẩm không tồn tại.', 404);
    const item = await CartItem.findOne({ where: { cartId: cart.id, packageId: pkg.id }, transaction, lock: transaction.LOCK.UPDATE });
    await assertAvailableComponents(pkg, transaction);
    const newQuantity = quantity;
    if (newQuantity > 99) throw new AppError('Số lượng vượt quá tồn kho hoặc giới hạn cho phép.', 422);
    await CartItem.destroy({ where: { cartId: cart.id, packageId: { [Op.ne]: pkg.id } }, transaction });
    if (item) {
      item.quantity = newQuantity;
      await item.save({ transaction });
    } else {
      await CartItem.create({ cartId: cart.id, packageId: pkg.id, quantity }, { transaction });
    }
    return serializeCart(await Cart.findByPk(cart.id, { include: cartInclude, transaction, lock: transaction.LOCK.UPDATE }));
  });
  return success(res, data, 'Đã chọn gói sản phẩm.', 201);
};

export const handlePutCartItemsById = async (req, res) => {
  const data = await editSelection(req.user.id, async (cart, transaction) => {
    const item = await CartItem.findOne({ where: { id: req.params.id, cartId: cart.id }, transaction, lock: transaction.LOCK.UPDATE });
    if (!item) throw new AppError('Không tìm thấy gói đã chọn.', 404);
    const pkg = await ProductPackage.findOne({ where: { id: item.packageId, isActive: true }, include: [{ model: Product, as: 'product', required: true, where: { status: 'active' }, include: [{ model: Category, as: 'category', required: true, where: { isActive: true } }] }], transaction });
    if (!pkg || Number(req.body.quantity) > 99) throw new AppError('Gói không khả dụng hoặc số lượng vượt tồn kho.', 422);
    await assertAvailableComponents(pkg, transaction);
    item.quantity = Number(req.body.quantity);
    await item.save({ transaction });
  });
  return success(res, data, 'Đã cập nhật lựa chọn.');
};

export const handleDeleteCartItemsById = async (req, res) => {
  const data = await editSelection(req.user.id, async (cart, transaction) => {
    if (!await CartItem.destroy({ where: { id: req.params.id, cartId: cart.id }, transaction }))
      throw new AppError('Không tìm thấy gói đã chọn.', 404);
  });
  return success(res, data, 'Đã bỏ lựa chọn.');
};

export const handleDeleteCart = async (req, res) => {
  const data = await editSelection(req.user.id, (cart, transaction) => CartItem.destroy({ where: { cartId: cart.id }, transaction }));
  return success(res, data, 'Đã bỏ lựa chọn.');
};
