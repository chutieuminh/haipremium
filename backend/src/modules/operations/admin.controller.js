import { getWebsiteSettings } from '../../services/websiteSettings.js';
import { Op, literal } from 'sequelize';
import { Order, OrderItem, Product, User, SupportRequest, RefreshToken } from '../../models.js';
import { sequelize } from '../../config.js';
import { ensureFinanceColumns } from '../../services/catalogSchema.js';
import { AppError, success } from '../../common/http.js';
import { audit } from '../../common/audit.js';
import { hasAdminPermission } from '../../common/permissions.js';
import { escapeLike, pageParams } from '../../services/validation.js';
import { pageMeta, orderInclude } from '../admin-shared.js';
import { serializeOrder } from '../../common/serializers.js';

const latestOnly=literal("NOT EXISTS (SELECT 1 FROM orders r WHERE r.renewalItemId=OrderItem.id AND r.orderStatus='completed')");
const renewalWaitingSql="EXISTS (SELECT 1 FROM orders r WHERE r.renewalItemId=OrderItem.id AND r.orderStatus IN ('pending','pending_payment','payment_review','paid','processing'))";
const renewalWaiting=literal(renewalWaitingSql);
const serviceInclude=[{model:Order,as:'order',required:true,where:{orderStatus:'completed'},attributes:['id','orderCode','userId','customerName','customerEmail','customerPhone','completedAt','renewalItemId']},{model:Product,as:'product',paranoid:false,attributes:['id','name','logo']}];
function serviceCondition(status,now=new Date(),warningDays=7){
 const soon=new Date(now.getTime()+warningDays*86400000);
 const conditions={active:{expiresAt:{[Op.gt]:soon}},expiring:{expiresAt:{[Op.gt]:now,[Op.lte]:soon}},expired:{expiresAt:{[Op.lte]:now}},unknown:{expiresAt:null},renewal:renewalWaiting};
 return {[Op.and]:[latestOnly,...(Object.hasOwn(conditions,status)?[conditions[status]]:[])]};
}
export async function serviceSummary(userId){
 // One aggregate query instead of one scan per status.
 const warningDays=Number((await getWebsiteSettings()).expiry_warning_days)||7;
 const now=new Date(), soon=new Date(now.getTime()+7*86400000);
 const t=sequelize.escape(now), limit=sequelize.escape(soon);
 const fields={all:'COUNT(*)',active:`SUM(OrderItem.expiresAt>${limit})`,expiring:`SUM(OrderItem.expiresAt>${t} AND OrderItem.expiresAt<=${limit})`,expired:`SUM(OrderItem.expiresAt<=${t})`,unknown:'SUM(OrderItem.expiresAt IS NULL)',renewal:`SUM(${renewalWaitingSql})`};
 const orderWhere = userId ? { ...serviceInclude[0].where, userId } : serviceInclude[0].where;
 const [row]=await OrderItem.findAll({where:serviceCondition('all',now,warningDays),include:[{...serviceInclude[0],where:orderWhere,attributes:[]}],attributes:Object.entries(fields).map(([key,sql])=>[literal(sql),key]),raw:true});
 return Object.fromEntries(Object.keys(fields).map(key=>[key,Number(row?.[key])||0]));
}
export async function getServices(req,res){
 const page=pageParams(req.query,30);
 const warningDays=Number((await getWebsiteSettings()).expiry_warning_days)||7;
 const where=serviceCondition(req.query.status,new Date(),warningDays);
 if(req.query.q){const q='%'+escapeLike(req.query.q,150)+'%';where[Op.and].push({[Op.or]:[{productName:{[Op.like]:q}},{packageName:{[Op.like]:q}},{'$order.orderCode$':{[Op.like]:q}},{'$order.customerName$':{[Op.like]:q}},{'$order.customerEmail$':{[Op.like]:q}},{'$order.customerPhone$':{[Op.like]:q}}]});}
 const include=serviceInclude.map(x=>({...x}));
 let filterUserId = null;
 if(req.query.userId){const id=Number(req.query.userId);if(!Number.isSafeInteger(id)||id<1)throw new AppError('ID khách hàng không hợp lệ.',422);filterUserId=id;include[0].where={...include[0].where,userId:id};}
 const [result,summary]=await Promise.all([OrderItem.findAndCountAll({where,include,distinct:true,limit:page.limit,offset:page.offset,order:[[literal('OrderItem.expiresAt IS NULL'),'ASC'],['expiresAt','ASC'],['id','DESC']],attributes:{exclude:['unitCostSnapshot'],include:[[renewalWaiting,'renewalPending']]}}),serviceSummary(filterUserId)]);
 return success(res,result.rows,'',200,{...pageMeta(page,result.count),summary});
}
export async function getCustomerOverview(req,res){
 const user=await User.findOne({where:{id:req.params.id,role:'customer'},attributes:['id','fullName','email','phone','status','createdAt','internalNote']});
 if(!user)throw new AppError('Không tìm thấy khách hàng.',404);
 const owner={userId:user.id},page=pageParams(req.query,8);
 const [orderCount,spent,orders,supportCount,services,supportHistory]=await Promise.all([
 Order.count({where:owner}),Order.sum('total',{where:{...owner,orderStatus:'completed'}}),
 Order.findAll({where:owner,include:orderInclude,limit:page.limit,offset:page.offset,order:[['createdAt','DESC'],['id','DESC']]}),
 SupportRequest.count({where:owner}),
 OrderItem.findAll({where:serviceCondition('all'),include:[{...serviceInclude[0],where:{...serviceInclude[0].where,...owner}}],order:[['expiresAt','ASC']],limit:30,attributes:{exclude:['unitCostSnapshot']}}),
 SupportRequest.findAll({where:owner,attributes:['id','subject','status','createdAt','orderId'],limit:8,order:[['createdAt','DESC'],['id','DESC']]})
 ]);
 return success(res,{user,orderCount,spent:Number(spent)||0,supportCount,supportHistory,orders:orders.map(o=>serializeOrder(o,{includeFinancials:hasAdminPermission(req.user,"finance")})),orderPagination:pageMeta(page,orderCount),services});
}
export async function getOperations(){
 const fields={pending:"SUM(orderStatus IN ('pending','pending_payment','payment_review'))",processing:"SUM(orderStatus IN ('paid','processing'))",renewals:"SUM(renewalItemId IS NOT NULL AND orderStatus IN ('pending','pending_payment','payment_review','paid','processing'))",telegram:"SUM(telegramPending=1 AND telegramAttempts>0)"};
 const [services,orderRows,support]=await Promise.all([serviceSummary(),
 Order.findAll({attributes:Object.entries(fields).map(([key,sql])=>[literal(sql),key]),raw:true}),
 SupportRequest.count({where:{status:{[Op.in]:['open','in_progress']}}})
 ]);
 const counts=Object.fromEntries(Object.keys(fields).map(key=>[key,Number(orderRows[0]?.[key])||0]));
 return {services,...counts,support};
}
export async function getAlerts(req, res) {
  const ops = await getOperations();
  const canOrders = hasAdminPermission(req.user, 'orders');
  const canServices = hasAdminPermission(req.user, 'services');
  const canSupport = hasAdminPermission(req.user, 'support');
  return success(res, {
    services: canServices ? ops.services : { active: 0, expiring: 0, expired: 0, unknown: 0, renewal: 0 },
    pending: canOrders ? ops.pending : 0,
    processing: canOrders ? ops.processing : 0,
    renewals: canOrders || canServices ? ops.renewals : 0,
    telegram: canOrders ? ops.telegram : 0,
    support: canSupport ? ops.support : 0,
  });
}
export async function getAdminSessions(req,res){
 const rows=await RefreshToken.findAll({where:{userId:req.user.id,revokedAt:null,expiresAt:{[Op.gt]:new Date()}},attributes:['id','createdAt','updatedAt','expiresAt'],order:[['updatedAt','DESC']],limit:100});
 return success(res,rows.map(row=>({...row.get({plain:true}),current:Number(row.id)===Number(req.authSessionId)})));
}
export async function revokeAdminSessions(req,res){
 if(!req.authSessionId)throw new AppError('Phiên đăng nhập không hợp lệ.',401);
 await RefreshToken.update({revokedAt:new Date()},{where:{userId:req.user.id,id:{[Op.ne]:req.authSessionId},revokedAt:null}});
 await audit(req,'ADMIN_SESSIONS_REVOKED','User',req.user.id);
 return success(res,null,'Đã thu hồi các phiên đăng nhập khác.');
}
function reportRange(query){
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date());
 const from=String(query.from||today.slice(0,7)+'-01'),to=String(query.to||today);
 const valid=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
 try{if(!valid(from)||!valid(to)||from>to||new Date(to)-new Date(from)>366*86400000)throw Error();}catch{throw new AppError('Khoảng ngày báo cáo không hợp lệ (tối đa 367 ngày).',422);}
 return {from,to,where:{orderStatus:'completed',completedAt:{[Op.gte]:new Date(from+'T00:00:00+07:00'),[Op.lt]:new Date(new Date(to+'T00:00:00+07:00').getTime()+86400000)}}};
}
export function orderProfit(order){
 const items=order.items||[];
 const known=items.length>0&&items.every(i=>i.unitCostSnapshot!=null);
 const cost=known?items.reduce((sum,i)=>sum+Math.round(Number(i.unitCostSnapshot)*100)*Number(i.quantity),0)/100:null;
 const extra=Number(order.extraCost||0), revenue=Number(order.total);
 const singleItem = items.length === 1 ? items[0] : null;
 return {
  id:order.id,
  orderCode:order.orderCode,
  customerName:order.customerName || null,
  completedAt:order.completedAt,
  itemCount:items.length,
  unitCost:singleItem && singleItem.unitCostSnapshot != null ? Number(singleItem.unitCostSnapshot) : null,
  quantity:singleItem ? Number(singleItem.quantity) : null,
  revenue,
  cost,
  extra,
  profit:known?Math.round((revenue-cost-extra)*100)/100:null,
 };
}
const financeInclude=[{model:OrderItem,as:'items',separate:true,attributes:['id','orderId','unitCostSnapshot','quantity'],order:[['id','ASC']]}];
const financeOrderFields=['id','orderCode','customerName','completedAt','total','subtotal','extraCost'];

export async function withFinanceSchemaRetry(action, repair=ensureFinanceColumns){
 try{return await action();}
 catch(error){
  const source=error.original||error.parent||error;
  // Do not run migrations for unrelated database/network errors.
  if(source.code!=='ER_BAD_FIELD_ERROR'||!/extraCost|unitCostSnapshot|costPrice/i.test(source.sqlMessage||source.message||error.message||''))throw error;
  await repair();
  return action();
 }
}
const cents=value=>Math.round(Number(value||0)*100);

// Allocate exact cents across multiple order items without rounding drift.
function allocateCents(total,weights){
 const sum=weights.reduce((a,b)=>a+b,0), shares=weights.map(w=>sum>0?total*w/sum:total/weights.length);
 const out=shares.map(Math.floor);
 const rest=total-out.reduce((a,b)=>a+b,0);
 const ranks=shares.map((v,i)=>({i,frac:v-out[i]})).sort((a,b)=>b.frac-a.frac||a.i-b.i);
 for(let i=0;i<rest;i++)out[ranks[i].i]++;
 return out;
}
export function summarizeFinanceOrders(orders,aggregate={revenueCents:0,knownRevenueCents:0,costCents:0,extraCents:0,profitCents:0,missing:0,orderCount:0,products:new Map()},includeProducts=false){
 if(aggregate.knownRevenueCents==null)aggregate.knownRevenueCents=0;
 if(aggregate.costCents==null)aggregate.costCents=0;
 if(aggregate.extraCents==null)aggregate.extraCents=0;
 if(aggregate.orderCount==null)aggregate.orderCount=0;
 for(const order of orders){
  const result=orderProfit(order);
  const revCents=cents(result.revenue);
  const extCents=cents(result.extra);
  aggregate.orderCount++;
  aggregate.revenueCents+=revCents;
  aggregate.extraCents+=extCents;
  if(result.profit==null){
   aggregate.missing++;
  }else{
   aggregate.knownRevenueCents+=revCents;
   aggregate.costCents+=cents(result.cost);
   aggregate.profitCents+=cents(result.profit);
  }
  if(!includeProducts||!order.items?.length)continue;
  const weights=order.items.map(i=>Math.max(0,cents(i.lineTotal)));
  const revenues=allocateCents(cents(order.total),weights),extras=allocateCents(cents(order.extraCost),weights);
  order.items.forEach((item,i)=>{
   const key=String(item.productId), row=aggregate.products.get(key)||{productId:item.productId,name:item.productName,quantity:0,revenueCents:0,knownRevenueCents:0,costCents:0,extraCents:0,profitCents:0,missing:0};
   const qty=Number(item.quantity)||0;
   row.quantity+=qty;
   row.revenueCents+=revenues[i];
   row.extraCents+=extras[i];
   if(item.unitCostSnapshot==null){
    row.missing++;
   }else{
    const itemCost=cents(item.unitCostSnapshot)*qty;
    row.knownRevenueCents+=revenues[i];
    row.costCents+=itemCost;
    row.profitCents+=revenues[i]-extras[i]-itemCost;
   }
   aggregate.products.set(key,row);
  });
 }
 return aggregate;
}
async function calculateFinanceSummary(where,includeProducts){
 const aggregate={revenueCents:0,knownRevenueCents:0,costCents:0,extraCents:0,profitCents:0,missing:0,orderCount:0,products:new Map()};
 // ORM queries avoid raw SQL alias/placeholder compatibility issues. Keyset
 // batches bound memory and avoid duplicate orders due to item joins.
 let lastId=0;
 const include=[{...financeInclude[0],attributes:[...financeInclude[0].attributes,...(includeProducts?['productId','productName','lineTotal']:[])]}];
 while(true){
  const rows=await Order.findAll({where:{...where,id:{[Op.gt]:lastId}},attributes:financeOrderFields,include,order:[['id','ASC']],limit:250});
  summarizeFinanceOrders(rows,aggregate,includeProducts);
  if(rows.length<250)break;
  const nextId=Number(rows[rows.length-1].id);
  if(!Number.isSafeInteger(nextId)||nextId<=lastId)throw new Error('Invalid finance pagination cursor');
  lastId=nextId;
 }
 const base={revenue:aggregate.revenueCents/100,knownProfit:aggregate.profitCents/100,missing:aggregate.missing};
 if(!includeProducts)return base;
 return {
  ...base,
  orderCount:aggregate.orderCount,
  knownCount:Math.max(0,aggregate.orderCount-aggregate.missing),
  knownRevenue:aggregate.knownRevenueCents/100,
  totalCost:aggregate.costCents/100,
  totalExtra:aggregate.extraCents/100,
  byProduct:[...aggregate.products.values()]
   .map(({productId,name,quantity,revenueCents,knownRevenueCents,costCents,extraCents,profitCents,missing})=>({
    productId,
    name,
    quantity,
    revenue:revenueCents/100,
    knownRevenue:knownRevenueCents/100,
    cost:costCents/100,
    extra:extraCents/100,
    knownProfit:profitCents/100,
    missing,
   }))
   .sort((a,b)=>b.revenue-a.revenue),
 };
}
export async function financeSummary(where){
 return withFinanceSchemaRetry(()=>calculateFinanceSummary(where,false));
}
export async function getFinance(req,res){
 const {from,to,where}=reportRange(req.query),page=pageParams(req.query,30);
 const listWhere={...where};
 const andClauses=[];
 if(req.query.q){
  const q=`%${escapeLike(req.query.q,100)}%`;
  andClauses.push({[Op.or]:[{orderCode:{[Op.like]:q}},{customerName:{[Op.like]:q}},{customerEmail:{[Op.like]:q}}]});
 }
 if(req.query.filter==='missing'){
  andClauses.push(literal('EXISTS (SELECT 1 FROM order_items oi WHERE oi.orderId = Order.id AND oi.unitCostSnapshot IS NULL)'));
 }else if(req.query.filter==='known'){
  andClauses.push(literal('EXISTS (SELECT 1 FROM order_items oi WHERE oi.orderId = Order.id) AND NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.orderId = Order.id AND oi.unitCostSnapshot IS NULL)'));
 }
 if(andClauses.length)listWhere[Op.and]=andClauses;
 const [rows,count,summary]=await withFinanceSchemaRetry(()=>Promise.all([
  Order.findAll({where:listWhere,attributes:financeOrderFields,include:financeInclude,limit:page.limit,offset:page.offset,order:[['completedAt','DESC'],['id','DESC']]}),
  Order.count({where:listWhere}),calculateFinanceSummary(where,true)
 ]));
 return success(res,rows.map(orderProfit),'',200,{...pageMeta(page,count),summary:{from,to,...summary}});
}
const csvCell=value=>{let text=String(value??'');if(/^\s*[=+\-@\t\r]/.test(text)&&typeof value!=='number')text="'"+text;return '"'+text.replaceAll('"','""')+'"';};
const formatVnDateTime = (value) => {
 if (!value) return '';
 const d = new Date(value);
 if (!Number.isFinite(d.getTime())) return '';
 return new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
 }).format(d);
};
export async function exportFinance(req,res){
 const {from,to,where}=reportRange(req.query);
 const count=await Order.count({where});
 if(count>10000)throw new AppError('Quá nhiều đơn, hãy thu hẹp khoảng ngày.',422);
 const orders=await withFinanceSchemaRetry(()=>Order.findAll({where,attributes:financeOrderFields,include:financeInclude,order:[['completedAt','DESC'],['id','DESC']]}));
 const fields=['Mã đơn','Ngày bàn giao (VN)','Doanh thu','Giá vốn','Chi phí','Lợi nhuận'];
 const lines=[fields,...orders.map(o=>{const r=orderProfit(o);return [r.orderCode,formatVnDateTime(r.completedAt),r.revenue,r.cost,r.extra,r.profit];})];
 res.set('Cache-Control','no-store').attachment(`finance-${from}-${to}.csv`).type('text/csv; charset=utf-8').send('\uFEFF'+lines.map(row=>row.map(csvCell).join(',')).join('\r\n'));
}
