import { createAdminOrder } from './admin.service.js';
import { Op } from 'sequelize';
import { sequelize } from "../../config.js";
import { Order } from "../../models.js";

import { AppError, success } from '../../common/http.js';
import { audit } from '../../common/audit.js';
import { serializeOrder } from '../../common/serializers.js';
import { lockOrder, normalizeOrderStatus, transitionOrder } from "../../services/orders.js";

import { requestOrderCode } from "../../services/checkout.js";
import { optionalPage, pageMeta, orderInclude } from "../admin-shared.js";

export const getOrders = async (req, res) => {
  const where = {};
  if (req.query.status) where.orderStatus = req.query.status;
  if (req.query.q) where[Op.or] = [{ orderCode: { [Op.like]: `%${req.query.q}%` } }, { customerEmail: { [Op.like]: `%${req.query.q}%` } }, { customerName: { [Op.like]: `%${req.query.q}%` } }];
  const page = optionalPage(req.query);
  const options = { where, include: orderInclude, order: [['createdAt','DESC'],['id','DESC']], distinct: true };
  if (!page) return success(res, (await Order.findAll(options)).map(serializeOrder));
  const { rows, count } = await Order.findAndCountAll({ ...options, limit: page.limit, offset: page.offset });
  return success(res, rows.map(serializeOrder), 'Đã tải đơn hàng.', 200, pageMeta(page, count));
};

export const postOrders = async (req, res) => {
  const code = requestOrderCode('admin:'+req.user.id,req.body.requestId,'HPA');
  const created = await createAdminOrder(req.body, code);
  await audit(req, 'ORDER_CREATED_BY_ADMIN', 'Order', created.id, { orderCode: created.orderCode });
  return success(res, serializeOrder(created), 'Đã tạo đơn hàng.', 201);
};

export const getOrdersById = async (req, res) => {
  const order = await Order.findByPk(req.params.id, { include: orderInclude });
  if (!order) throw new AppError('Không tìm thấy đơn hàng.', 404);
  return success(res, serializeOrder(order));
};

export const putOrdersById = async (req, res) => {
  const order = await sequelize.transaction(async transaction => {
    const current = await lockOrder(req.params.id, transaction);
    const status = normalizeOrderStatus(current.orderStatus);
    if (req.body.discountAmount !== undefined || req.body.subtotal !== undefined || req.body.total !== undefined)
      throw new AppError('Không được sửa trực tiếp giá trị đơn đã tạo.', 422);
    for (const key of ['customerName', 'customerEmail', 'customerPhone', 'note', 'internalNote'])
      if (req.body[key] !== undefined) current[key] = req.body[key];
    if (req.body.orderStatus !== undefined && req.body.orderStatus !== status)
      await transitionOrder(current, req.body.orderStatus, transaction);
    await current.save({ transaction });
    return current;
  });
  await audit(req, 'ORDER_UPDATED', 'Order', order.id);
  return success(res, serializeOrder(await Order.findByPk(order.id, { include: orderInclude })), 'Đã cập nhật đơn hàng.');
};

export const putOrdersByIdStatus = async (req, res) => {
  const order = await sequelize.transaction(async transaction => {
    const current = await lockOrder(req.params.id, transaction);
    if (req.body.internalNote !== undefined) current.internalNote = req.body.internalNote;
    await transitionOrder(current, req.body.orderStatus, transaction);
    await current.save({ transaction });
    return current;
  });
  await audit(req, 'ORDER_STATUS_CHANGED', 'Order', order.id, { status: order.orderStatus });
  return success(res, serializeOrder(order), 'Đã cập nhật trạng thái đơn.');
};

export const postOrdersByIdDeliver = async (req, res) => {
  const order = await sequelize.transaction(async transaction => {
    const current = await lockOrder(req.params.id, transaction);
    return transitionOrder(current, 'completed', transaction, { allowCompletion: true });
  });
  await audit(req, 'ORDER_DELIVERED', 'Order', order.id);
  return success(res, { orderId: order.id, orderCode: order.orderCode }, 'Đã xác nhận bàn giao và hoàn thành đơn.');
};

export const deleteOrdersById = async (req, res) => {
  // Keep historical records instead of physically destroying orders.
  const order = await sequelize.transaction(async transaction => {
    const current = await lockOrder(req.params.id, transaction);
    return transitionOrder(current, 'cancelled', transaction);
  });
  await audit(req, 'ORDER_CANCELLED', 'Order', order.id);
  return success(res, serializeOrder(order), 'Đã hủy đơn và giữ lịch sử.');
};
