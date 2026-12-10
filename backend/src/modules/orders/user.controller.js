import { createCustomerOrder } from './user.service.js';
import { sendTelegram, orderTelegramText, telegramAdminUrl } from '../../services/telegram.js';
import { Op } from 'sequelize';
import { Inventory, Order, OrderDelivery, OrderItem } from "../../models.js";

import { AppError, audit, decryptSecret, serializeOrder, success } from "../../utils.js";
import { requestOrderCode } from "../../services/checkout.js";
import { pageParams } from "../../services/validation.js";

import { orderInclude } from "../user-shared.js";

export const handlePostOrders = async (req, res) => {
  const code = requestOrderCode(req.user.id, req.body.requestId);
  const result = await createCustomerOrder(req.user.id, req.body, code);
  const { order, replay } = result;
  if (!replay) void sendTelegram(orderTelegramText(order), { html: true, adminUrl: telegramAdminUrl() });
  if (!replay) await audit(req, 'ORDER_CREATED', 'Order', order.id, { orderCode: order.orderCode, total: order.total });
  return success(res, serializeOrder(order, { customer: true, includeDeliveries: false }), replay ? 'Đơn hàng đã được tạo trước đó.' : 'Tạo đơn hàng thành công.', replay ? 200 : 201);
};

export const handleGetOrdersRequestsByRequestId = async (req, res) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(req.params.requestId)) throw new AppError('Mã yêu cầu không hợp lệ.', 422);
  const order = await Order.findOne({ where: { orderCode: requestOrderCode(req.user.id, req.params.requestId), userId: req.user.id }, include: orderInclude });
  if (!order) throw new AppError('Chưa tìm thấy đơn hàng.', 404);
  return success(res, serializeOrder(order, { customer: true, includeDeliveries: false }));
};

export const handleGetOrdersMyOrders = async (req, res) => {
  const opts={where:{userId:req.user.id},include:orderInclude,order:[['createdAt','DESC'],['id','DESC']]};
  const format=order=>serializeOrder(order,{customer:true,includeDeliveries:false});
  if(req.query.page===undefined && req.query.limit===undefined)return success(res,(await Order.findAll(opts)).map(format));
  const page=pageParams(req.query);const {rows,count}=await Order.findAndCountAll({...opts,limit:page.limit,offset:page.offset,distinct:true});
  return success(res,rows.map(format),'Đã tải đơn hàng.',200,{page:page.page,limit:page.limit,totalItems:count,totalPages:Math.max(1,Math.ceil(count/page.limit))});
};

export const handleGetOrdersByOrderCode = async (req, res) => {
  const order = await Order.findOne({ where: { orderCode: req.params.orderCode, userId: req.user.id }, include: orderInclude });
  if (!order) throw new AppError('Không tìm thấy đơn hàng.', 404);
  return success(res, serializeOrder(order, { customer: true, includeDeliveries: false }));
};

export const handleGetOrdersByOrderCodeDeliveries = async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const order = await Order.findOne({ where: { orderCode: req.params.orderCode, userId: req.user.id } });
  if (!order) throw new AppError('Không tìm thấy đơn hàng.', 404);
  if (order.orderStatus !== 'completed') throw new AppError('Đơn hàng chưa hoàn thành bàn giao.', 422);
  const deliveries = await OrderDelivery.findAll({
    where: { userId: req.user.id },
    include: [{
      model: OrderItem,
      as: 'orderItem',
      required: true,
      where: { orderId: order.id },
    }, { model: Inventory, as: 'inventory' }],
  });
  const data = deliveries.map((delivery) => ({
    id: delivery.id,
    productName: delivery.orderItem.productName,
    packageName: delivery.orderItem.packageName,
    deliveredAt: delivery.deliveredAt,
    expiresAt: delivery.inventory.expiresAt,
    type: delivery.inventory.type,
    loginEmail: delivery.inventory.loginEmail,
    loginUsername: delivery.inventory.loginUsername,
    password: decryptSecret(delivery.inventory.encryptedPassword),
    activationCode: decryptSecret(delivery.inventory.encryptedActivationCode),
    recoveryInfo: decryptSecret(delivery.inventory.encryptedRecoveryInfo),
    additionalInformation: delivery.inventory.additionalInformation,
  }));
  if (deliveries.length) await OrderDelivery.update({ viewedAt: new Date() }, { where: { id: { [Op.in]: deliveries.map((item) => item.id) } } });
  await audit(req, 'SENSITIVE_DELIVERY_VIEWED', 'Order', order.id, { deliveryCount: data.length });
  return success(res, data);
};
