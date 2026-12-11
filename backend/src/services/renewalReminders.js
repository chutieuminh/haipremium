import { Op,literal } from 'sequelize';
import { Order,OrderItem,Notification } from '../models.js';
import { sequelize } from '../config.js';
import { getWebsiteSettings } from './websiteSettings.js';
import { notify } from './notifications.js';
const DAY=86400000;
export function reminderWindow(now,days){return {from:new Date(now-(days===0?DAY:0)+(days>0?(days-1)*DAY:0)),to:new Date(now+days*DAY)};}
export async function sendRenewalReminders(now=new Date()){
  const config=await getWebsiteSettings();
  if(config.renew_notifications!=='true')return 0;
  const schedule=[...new Set(String(config.renew_reminder_days).split(',').filter(Boolean).map(Number).filter(n=>Number.isInteger(n)&&n>=0&&n<=90))];
  let sent=0;
  for(const days of schedule){
    if(config[days===0?'renew_after':'renew_before']==='false')continue;
    const {from,to}=reminderWindow(now.getTime(),days);
    const suffix='&days='+days;
    const linkPrefix='/renew?item=';
    const linked=literal("NOT EXISTS (SELECT 1 FROM orders renewed WHERE renewed.renewalItemId=OrderItem.id AND renewed.orderStatus IN ('pending','pending_payment','payment_review','paid','processing','completed'))");
    const missing=literal("NOT EXISTS (SELECT 1 FROM notifications n WHERE n.userId=`order`.userId AND n.link=CONCAT("+sequelize.escape(linkPrefix)+",OrderItem.id,"+sequelize.escape(suffix)+"))");
    const rows=await OrderItem.findAll({where:{expiresAt:{[Op.gt]:from,[Op.lte]:to},[Op.and]:[linked,missing]},include:[{model:Order,as:'order',required:true,where:{orderStatus:'completed'},attributes:['userId']}],attributes:['id'],order:[['expiresAt','ASC']],limit:100});
    for(const row of rows){
      await sequelize.transaction(async transaction=>{
        const item=await OrderItem.findByPk(row.id,{transaction,lock:transaction.LOCK.UPDATE,include:[{model:Order,as:'order',required:true,where:{orderStatus:'completed'},attributes:['userId']}]});
        if(!item?.order||!item.expiresAt||new Date(item.expiresAt)<=from||new Date(item.expiresAt)>to)return;
        const renewal=await Order.findOne({where:{renewalItemId:item.id,orderStatus:{[Op.notIn]:['cancelled','refunded']}},transaction});
        if(renewal)return;
        const link=linkPrefix+item.id+suffix;
        if(await Notification.findOne({where:{userId:item.order.userId,link},transaction}))return;
        await notify(item.order.userId,'system',days?'Gói sắp hết hạn':'Gói đã hết hạn',String(item.packageName||item.productName||'Dịch vụ').slice(0,300)+(days?' — hạn còn không quá '+days+' ngày.':' — đã hết hạn. Hãy kiểm tra nhu cầu gia hạn.'),link,transaction);
        sent++;
      });
    }
  }
  return sent;
}
