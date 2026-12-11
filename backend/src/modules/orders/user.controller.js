import { getWebsiteSettings } from '../../services/websiteSettings.js';
import { transitionOrder } from '../../services/orders.js';
import { createCustomerOrder } from './user.service.js';
import { Op, fn, col, literal } from 'sequelize';
import { sequelize } from '../../config.js';
import { Inventory, Order, OrderDelivery, OrderItem, Product } from "../../models.js";

import { AppError, success } from '../../common/http.js';
import { audit } from '../../common/audit.js';
import { decryptSecret } from '../../common/encryption.js';
import { serializeOrder } from '../../common/serializers.js';
import { requestOrderCode } from "../../services/checkout.js";
import { pageParams } from "../../services/validation.js";

import { orderInclude } from "../user-shared.js";

export const handlePostOrders = async (req, res) => {
  const code = requestOrderCode(req.user.id, req.body.requestId);
  const result = await createCustomerOrder(req.user.id, req.body, code);
  const { order, replay } = result;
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
  if (req.query.view === 'history') {
    const {page,limit,offset} = pageParams(req.query,8);
    const owner = {userId:req.user.id};
    const where = {...owner};
    const states = {pending:['pending','pending_payment','payment_review'],processing:['processing','paid'],completed:['completed'],cancelled:['cancelled','refunded']};
    if (Object.hasOwn(states,req.query.status)) where.orderStatus = {[Op.in]:states[req.query.status]};
    if (['7','30','90'].includes(req.query.period)) {
      const date = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date(Date.now()-(Number(req.query.period)-1)*86400000));
      where.createdAt = {[Op.gte]:new Date(date+'T00:00:00+07:00')};
    }
    const q = String(req.query.q || '').trim().slice(0,190);
    if(q) {
      const pattern = sequelize.escape('%'+q.replace(/[!%_]/g,'!$&')+'%');
      where[Op.and] = [literal(`(\`Order\`.\`orderCode\` LIKE ${pattern} ESCAPE '!' OR EXISTS (SELECT 1 FROM order_items oi WHERE oi.orderId = \`Order\`.id AND CONCAT_WS(' ',oi.productName,oi.packageName,oi.accountType) LIKE ${pattern} ESCAPE '!'))`)];
    }
    const sorting = {newest:[['createdAt','DESC']],oldest:[['createdAt','ASC']],highest:[['total','DESC'],['createdAt','DESC']],lowest:[['total','ASC'],['createdAt','DESC']]};
    const order = [...(Object.hasOwn(sorting,req.query.sort)?sorting[req.query.sort]:sorting.newest),['id','DESC']];
    const [{rows,count},groups] = await Promise.all([
      Order.findAndCountAll({where,order,limit,offset,distinct:true,include:[{model:OrderItem,as:'items',include:[{model:Product,as:'product',paranoid:false,attributes:['id','name','slug','logo']}]}]}),
      Order.findAll({where:owner,attributes:['orderStatus',[fn('COUNT',col('id')),'count'],[fn('SUM',col('total')),'spent']],group:['orderStatus'],raw:true}),
    ]);
    const summary={counts:{all:0,pending:0,processing:0,completed:0,cancelled:0},spent:0};
    for(const group of groups){const n=Number(group.count)||0;summary.counts.all+=n;for(const [name,values] of Object.entries(states))if(values.includes(group.orderStatus))summary.counts[name]+=n;if(group.orderStatus==='completed')summary.spent+=Number(group.spent)||0;}
    return success(res,rows.map(item=>serializeOrder(item,{customer:true,includeDeliveries:false})),'',200,{page,limit,totalItems:count,totalPages:Math.max(1,Math.ceil(count/limit)),summary});
  }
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

export const cancelCustomerOrder=async(req,res)=>{
  const config=await getWebsiteSettings();
  if(config.customer_cancel!=='true')throw new AppError('Cửa hàng chưa cho phép tự hủy đơn.',403);
  const order=await sequelize.transaction(async transaction=>{
    const current=await Order.findOne({where:{orderCode:req.params.orderCode,userId:req.user.id},transaction,lock:transaction.LOCK.UPDATE});
    if(!current)throw new AppError('Không tìm thấy đơn hàng.',404);
    if(current.orderStatus!=='pending')throw new AppError('Chỉ được hủy đơn chưa xử lý.',409);
    await transitionOrder(current,'cancelled',transaction);
    return current;
  });
  await audit(req,'ORDER_CUSTOMER_CANCELLED','Order',order.id);
  return success(res,null,'Đã hủy đơn hàng.');
};
