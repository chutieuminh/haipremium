import { createAdminOrder } from './admin.service.js';
import { Op, fn, col } from 'sequelize';
import { sequelize } from "../../config.js";
import { Order, OrderItem, ProductPackage } from "../../models.js";
import { activateOrderItems } from "../../services/serviceActivation.js";

import { hasAdminPermission } from '../../common/permissions.js';
import { AppError, success } from '../../common/http.js';
import { audit, buildFieldChanges, pickAuditSnapshot, toPlainAuditRecord } from '../../common/audit.js';
import { serializeOrder, packageWarrantyMode } from '../../common/serializers.js';
import { lockOrder, normalizeOrderStatus, transitionOrder } from "../../services/orders.js";

import { escapeLike, validateMoney } from '../../services/validation.js';
import { requestOrderCode } from "../../services/checkout.js";
import { flushTelegramOrders } from "../../services/telegramOrderQueue.js";
import { optionalPage, pageMeta, orderInclude } from "../admin-shared.js";

const serializeForAdmin = (req, order) => serializeOrder(order, { includeFinancials: hasAdminPermission(req.user, "finance") });

export const getOrders = async (req, res) => {
  const where = {};
  const states={pending:['pending','pending_payment','payment_review'],processing:['processing','paid'],completed:['completed'],cancelled:['cancelled','refunded']};
  if (Object.hasOwn(states,req.query.status)) where.orderStatus = {[Op.in]:states[req.query.status]};
  if (req.query.q) {
    const q = `%${escapeLike(req.query.q)}%`;
    where[Op.or] = [
      { orderCode: { [Op.like]: q } },
      { renewalOrderCode: { [Op.like]: q } },
      { customerEmail: { [Op.like]: q } },
      { customerName: { [Op.like]: q } },
      { customerPhone: { [Op.like]: q } },
    ];
  }
  const page = optionalPage(req.query);
  const sorts={oldest:[['createdAt','ASC']],highest:[['total','DESC']],lowest:[['total','ASC']],newest:[['createdAt','DESC']]};
  const options = { where, include: orderInclude, order: [...(Object.hasOwn(sorts,req.query.sort)?sorts[req.query.sort]:sorts.newest),['id','DESC']], distinct: true };
  if (!page) return success(res, (await Order.findAll(options)).map(order => serializeForAdmin(req, order)));
  const { rows, count } = await Order.findAndCountAll({ ...options, limit: page.limit, offset: page.offset });
  const meta=pageMeta(page,count);
  if(req.query.summary==='true'){
    const groups=await Order.findAll({attributes:['orderStatus',[fn('COUNT',col('id')),'count'],[fn('SUM',col('total')),'amount']],group:['orderStatus'],raw:true});
    const summary={all:0,pending:0,processing:0,completed:0,cancelled:0,totalValue:0,completedRevenue:0};
    for(const row of groups){const key=normalizeOrderStatus(row.orderStatus), n=Number(row.count)||0, amount=Number(row.amount)||0;summary.all+=n;if(Object.hasOwn(states,key))summary[key]+=n;if(key!=='cancelled')summary.totalValue+=amount;if(key==='completed')summary.completedRevenue+=amount;}
    meta.summary=summary;
  }
  return success(res, rows.map(order => serializeForAdmin(req, order)), 'Đã tải đơn hàng.', 200, meta);
};

export const postOrders = async (req, res) => {
  const code = requestOrderCode('admin:'+req.user.id,req.body.requestId,'HPA');
  const created = await createAdminOrder(req.body, code);
  await audit(req, 'ORDER_CREATED_BY_ADMIN', 'Order', created.id, {
    targetLabel: created.orderCode,
    orderCode: created.orderCode,
    snapshot: pickAuditSnapshot(created, ['orderCode', 'customerName', 'customerEmail', 'customerPhone', 'orderStatus', 'total']),
  });
  return success(res, serializeForAdmin(req, created), 'Đã tạo đơn hàng.', 201);
};

export const getOrdersById = async (req, res) => {
  const order = await Order.findByPk(req.params.id, { include: orderInclude });
  if (!order) throw new AppError('Không tìm thấy đơn hàng.', 404);
  return success(res, serializeForAdmin(req, order));
};

export const putOrdersById = async (req, res) => {
  const { order, changes } = await sequelize.transaction(async transaction => {
    const current = await lockOrder(req.params.id, transaction);
    const before = toPlainAuditRecord(current);
    const extraChanges = {};
    const status = normalizeOrderStatus(current.orderStatus);
    if (req.body.serviceDates !== undefined) {
      if (status !== 'completed' || !req.body.serviceDates || typeof req.body.serviceDates !== 'object' || Array.isArray(req.body.serviceDates)) throw new AppError('Chỉ cập nhật thời hạn đơn đã bàn giao.',422);
      const items=await OrderItem.findAll({where:{orderId:current.id},include:[{model:ProductPackage,as:'package',paranoid:false}],transaction,lock:transaction.LOCK.UPDATE});
      if(items.length!==1)throw new AppError('Chỉ cập nhật hạn riêng cho đơn một gói.',422);
      const item=items[0];
      const beforeDates = { activatedAt: item.activatedAt, expiresAt: item.expiresAt, warrantyExpiresAt: item.warrantyExpiresAt };
      const renewal=await Order.findOne({where:{renewalItemId:item.id,orderStatus:{[Op.notIn]:['cancelled','refunded']}},transaction,lock:transaction.LOCK.UPDATE});
      if(renewal)throw new AppError('Đơn gốc đã có gia hạn. Hãy xử lý đơn gia hạn trước.',409);
      const dates=req.body.serviceDates;
      const asIso=value=>{if(!value)return undefined;const date=new Date(value);if(!Number.isFinite(date.getTime()))throw new AppError('Ngày dịch vụ không hợp lệ.',422);return date.toISOString();};
      const activation=dates.activatedAt || asIso(item.activatedAt || current.completedAt);
      const warrantyMode=item.warrantyModeSnapshot ?? item.package?.warrantyMode ?? packageWarrantyMode({warrantyDays:item.warrantyDaysSnapshot ?? item.package?.warrantyDays,name:item.packageName});
      if(!activation)throw new AppError('Cần nhập ngày kích hoạt thực tế.',422);
      const activationChanged = Boolean(dates.activatedAt && asIso(dates.activatedAt) !== asIso(item.activatedAt || current.completedAt));
      await activateOrderItems(current,items,transaction,{
        activatedAt: activation,
        expiresAt: dates.expiresAt !== undefined ? dates.expiresAt : asIso(item.expiresAt),
        warrantyExpiresAt: dates.warrantyExpiresAt !== undefined
          ? dates.warrantyExpiresAt
          : (warrantyMode === 'full' || activationChanged ? undefined : asIso(item.warrantyExpiresAt)),
      });
      Object.assign(extraChanges, buildFieldChanges(beforeDates, { activatedAt: item.activatedAt, expiresAt: item.expiresAt, warrantyExpiresAt: item.warrantyExpiresAt }, ['activatedAt', 'expiresAt', 'warrantyExpiresAt']));
    }
    if(req.body.unitCostSnapshot!==undefined){
      if(req.body.unitCostSnapshot!==null)validateMoney(req.body.unitCostSnapshot,'unitCostSnapshot');
      const items=await OrderItem.findAll({where:{orderId:current.id},transaction,lock:transaction.LOCK.UPDATE});
      if(items.length!==1)throw new AppError('Chỉ có thể cập nhật giá vốn cho đơn một gói.',422);
      const prevCost = items[0].unitCostSnapshot;
      const nextCost = req.body.unitCostSnapshot===null?null:Number(req.body.unitCostSnapshot);
      await items[0].update({unitCostSnapshot:nextCost},{transaction});
      Object.assign(extraChanges, buildFieldChanges({ unitCostSnapshot: prevCost }, { unitCostSnapshot: nextCost }, ['unitCostSnapshot']));
    }
    if(req.body.extraCost!==undefined){validateMoney(req.body.extraCost,'extraCost');current.extraCost=Number(req.body.extraCost);}
    if (req.body.discountAmount !== undefined || req.body.subtotal !== undefined || req.body.total !== undefined)
      throw new AppError('Không được sửa trực tiếp giá trị đơn đã tạo.', 422);
    for (const key of ['customerName', 'customerEmail', 'customerPhone'])
      if (req.body[key] !== undefined && String(req.body[key]).trim() !== '') current[key] = req.body[key];
    for (const key of ['note', 'internalNote'])
      if (req.body[key] !== undefined) current[key] = req.body[key];
    if (req.body.orderStatus !== undefined && req.body.orderStatus !== status)
      await transitionOrder(current, req.body.orderStatus, transaction);
    await current.save({ transaction });
    const baseChanges = buildFieldChanges(before, current, ['orderStatus', 'customerName', 'customerEmail', 'customerPhone', 'note', 'internalNote', 'extraCost']);
    return { order: current, changes: { ...baseChanges, ...extraChanges } };
  });
  await audit(req, 'ORDER_UPDATED', 'Order', order.id, {
    targetLabel: order.orderCode,
    orderCode: order.orderCode,
    changes,
  });
  return success(res, hasAdminPermission(req.user, "orders") ? serializeForAdmin(req, await Order.findByPk(order.id, { include: orderInclude })) : { id: order.id }, 'Đã cập nhật đơn hàng.');
};

export const putOrdersByIdStatus = async (req, res) => {
  const { order, changes } = await sequelize.transaction(async transaction => {
    const current = await lockOrder(req.params.id, transaction);
    const before = toPlainAuditRecord(current);
    if (req.body.internalNote !== undefined) current.internalNote = req.body.internalNote;
    await transitionOrder(current, req.body.orderStatus, transaction);
    await current.save({ transaction });
    return {
      order: current,
      changes: buildFieldChanges(before, current, ['orderStatus', 'internalNote']),
    };
  });
  await audit(req, 'ORDER_STATUS_CHANGED', 'Order', order.id, {
    targetLabel: order.orderCode,
    orderCode: order.orderCode,
    status: order.orderStatus,
    changes,
  });
  return success(res, serializeForAdmin(req, order), 'Đã cập nhật trạng thái đơn.');
};

export const postOrdersByIdDeliver = async (req, res) => {
  const { order, prevStatus } = await sequelize.transaction(async transaction => {
    const current = await lockOrder(req.params.id, transaction);
    const prev = current.orderStatus;
    const delivered = await transitionOrder(current, 'completed', transaction, { allowCompletion: true, activation: req.body || {} });
    return { order: delivered, prevStatus: prev };
  });
  await audit(req, 'ORDER_DELIVERED', 'Order', order.id, {
    targetLabel: order.orderCode,
    orderCode: order.orderCode,
    changes: { orderStatus: { from: prevStatus, to: order.orderStatus } },
  });
  return success(res, { orderId: order.id, orderCode: order.orderCode }, 'Đã xác nhận bàn giao và hoàn thành đơn.');
};

export const postOrdersByIdRetryTelegram = async (req, res) => {
  if (!process.env.TELEGRAM_BOT_TOKEN?.trim() || !process.env.TELEGRAM_CHAT_ID?.trim()) {
    throw new AppError('Chưa cấu hình Telegram Bot trên máy chủ.', 422);
  }
  const order = await sequelize.transaction(async (transaction) => {
    const current = await lockOrder(req.params.id, transaction);
    current.telegramPending = true;
    current.telegramNextAttemptAt = new Date();
    await current.save({ transaction });
    return current;
  });
  await flushTelegramOrders();
  const refreshed = await Order.findByPk(order.id, { include: orderInclude }) || order;
  await audit(req, 'ORDER_TELEGRAM_RETRIED', 'Order', order.id, { sent: !refreshed.telegramPending });
  if (refreshed.telegramPending) {
    throw new AppError('Chưa gửi được thông báo Telegram. Hệ thống sẽ tự thử lại.', 502);
  }
  return success(res, serializeForAdmin(req, refreshed), 'Đã gửi lại thông báo Telegram thành công.');
};

export const deleteOrdersById = async (req, res) => {
  // Keep historical records instead of physically destroying orders.
  const { order, prevStatus } = await sequelize.transaction(async transaction => {
    const current = await lockOrder(req.params.id, transaction);
    const prev = current.orderStatus;
    const cancelled = await transitionOrder(current, 'cancelled', transaction);
    return { order: cancelled, prevStatus: prev };
  });
  await audit(req, 'ORDER_CANCELLED', 'Order', order.id, {
    targetLabel: order.orderCode,
    orderCode: order.orderCode,
    changes: { orderStatus: { from: prevStatus, to: order.orderStatus } },
  });
  return success(res, serializeForAdmin(req, order), 'Đã hủy đơn và giữ lịch sử.');
};
