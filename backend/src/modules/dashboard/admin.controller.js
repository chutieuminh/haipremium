import { getOperations, financeSummary } from '../operations/admin.controller.js';
import { Op, fn, col, literal } from 'sequelize';
import { sequelize } from '../../config.js';
import { Order, OrderItem, Product, User } from '../../models.js';
import { numberValue, orderStatusLabels } from '../../common/serializers.js';
import { hasAdminPermission } from '../../common/permissions.js';
import { success } from '../../common/http.js';

// Only select fields required by the dashboard. Do not load every catalog
// package, cost snapshot or internal customer field for eight recent orders.
const recentOrderFields=['id','orderCode','customerName','customerEmail','total','orderStatus','createdAt'];
const recentItemFields=['id','orderId','productName','packageName','quantity'];

function recentOrder(order){
 const plain=order.get?order.get({plain:true}):order;
 return {...plain,total:numberValue(plain.total),statusLabel:orderStatusLabels[plain.orderStatus]||plain.orderStatus};
}

export async function getDashboard(req,res){
 const now=new Date();
 const localDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(now);
 const startOfDay=new Date(localDate+'T00:00:00+07:00');
 const startOfMonth=new Date(localDate.slice(0,7)+'-01T00:00:00+07:00');
 const end=new Date(now.getTime()+1);
 const completedSince=date=>({orderStatus:'completed',completedAt:{[Op.gte]:date,[Op.lt]:end}});
 const warnings=[];
 // Optional sections must not prevent the main dashboard from loading.
 // Never substitute zero for an unavailable financial or operational metric.
 const optional=async(key,action)=>{
  try{return await action();}
  catch(error){
   warnings.push(key);
   console.error('[dashboard]',key,error.name,error.original?.code||error.parent?.code||error.code||'unknown');
   return null;
  }
 };
 const [stats,recentOrders,topProducts,revenueChart,operations,finance]=await Promise.all([
  optional('stats',async()=>{
   // Two aggregate scans instead of eight concurrent queries competing for
   // the database pool, especially on a small Railway instance.
   const day=sequelize.escape(startOfDay),month=sequelize.escape(startOfMonth),until=sequelize.escape(end);
   const orderFields={
    todayRevenue:`SUM(CASE WHEN orderStatus='completed' AND completedAt>=${day} AND completedAt<${until} THEN total ELSE 0 END)`,
    monthRevenue:`SUM(CASE WHEN orderStatus='completed' AND completedAt>=${month} AND completedAt<${until} THEN total ELSE 0 END)`,
    totalOrders:'COUNT(*)',
    todayOrders:`SUM(createdAt>=${day} AND createdAt<${until})`,
    pendingOrders:"SUM(orderStatus IN ('pending','pending_payment','payment_review','paid','processing'))",
    completedOrders:"SUM(orderStatus='completed')",
   };
   const userFields={customers:'COUNT(*)',newCustomers:`SUM(createdAt>=${day} AND createdAt<${until})`};
   const attributes=fields=>Object.entries(fields).map(([key,sql])=>[literal(sql),key]);
   const [orders,users]=await Promise.all([
    Order.findAll({attributes:attributes(orderFields),raw:true}),
    User.findAll({where:{role:'customer'},attributes:attributes(userFields),raw:true}),
   ]);
   return Object.fromEntries([...Object.keys(orderFields),...Object.keys(userFields)].map(key=>[key,numberValue(orders[0]?.[key]??users[0]?.[key])]));
  }),
  optional('recentOrders',async()=>{
   const orders=await Order.findAll({attributes:recentOrderFields,include:[{model:OrderItem,as:'items',attributes:recentItemFields,separate:true,order:[['id','ASC']]}],order:[['createdAt','DESC'],['id','DESC']],limit:8});
   return orders.map(recentOrder);
  }),
  optional('topProducts',async()=>{
   const sales=await OrderItem.findAll({
    attributes:['productId',[fn('SUM',col('OrderItem.quantity')),'soldCount']],
    include:[{model:Order,as:'order',attributes:[],where:{orderStatus:'completed'},required:true},{model:Product,as:'product',attributes:[],required:true}],
    group:[col('OrderItem.productId')],
    order:[[fn('SUM',col('OrderItem.quantity')),'DESC'],[col('OrderItem.productId'),'ASC']],
    limit:5,raw:true,
   });
   if(!sales.length)return [];
   const byId=new Map(sales.map(row=>[Number(row.productId),Number(row.soldCount)]));
   const products=await Product.findAll({attributes:['id','name','logo','shortDescription'],where:{id:{[Op.in]:[...byId.keys()]}}});
   return products.map(row=>({id:row.id,name:row.name,logo:row.logo,shortDescription:row.shortDescription,soldCount:byId.get(Number(row.id))||0})).sort((a,b)=>b.soldCount-a.soldCount||a.id-b.id);
  }),
  optional('revenueChart',async()=>{
   const rows=await Order.findAll({attributes:[[fn('DATE',col('completedAt')),'date'],[fn('SUM',col('total')),'revenue']],where:completedSince(new Date(startOfDay.getTime()-29*86400000)),group:[fn('DATE',col('completedAt'))],order:[[fn('DATE',col('completedAt')),'ASC']],raw:true});
   return rows.map(row=>({date:row.date,revenue:numberValue(row.revenue)}));
  }),
  optional('operations',()=>getOperations()),
  hasAdminPermission(req.user,'finance') ? optional('finance',()=>financeSummary(completedSince(startOfMonth))) : Promise.resolve(null),
 ]);
 // If the DB itself is unavailable, return the normal API error instead of a
 // deceptively empty successful dashboard.
 if(warnings.length===(hasAdminPermission(req.user,'finance')?6:5)){const error=new Error('Dashboard data unavailable');error.status=503;throw error;}
 return success(res,{stats,recentOrders: hasAdminPermission(req.user,"orders") ? recentOrders : recentOrders?.map(({customerName,customerEmail,...order})=>order) ?? null,topProducts,revenueChart,operations,finance,warnings});
}
