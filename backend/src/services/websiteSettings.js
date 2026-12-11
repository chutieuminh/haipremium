import { readFileSync } from 'node:fs';
import { Setting } from '../models.js';
import { AppError } from '../common/http.js';
import { isValidEmailAddress } from './validation.js';
export const groups=JSON.parse(readFileSync(new URL('./websiteSettings.json',import.meta.url),'utf8'));
export const fields=groups.flatMap(group=>group[2]);
export const defaults=Object.fromEntries(fields.map(([key,, ,value])=>[key,value]));
const envHours=Number(process.env.ORDER_RESERVATION_HOURS);
if(Number.isInteger(envHours)&&envHours>=1&&envHours<=720)defaults.order_expiry_hours=String(envHours);
export const keys=Object.keys(defaults);
const error=(label)=>new AppError('Giá trị không hợp lệ: '+label,422);
export function validateWebsiteValue(key,raw){
  const field=fields.find(f=>f[0]===key);
  if(!field||typeof raw!=='string'||raw.length>30000)throw error(key);
  const [,label,type,,min,max]=field;
  let value=raw.trim();
  if(type==='boolean'&&!['true','false'].includes(value))throw error(label);
  if(type==='number'&&(!/^\d+$/.test(value)||Number(value)<min||Number(value)>max))throw error(label);
  if(type==='select'&&!min.includes(value))throw error(label);
  if(type==='email'&&value&&!isValidEmailAddress(value))throw error(label);
  if(['url','image'].includes(type)&&value){
    if(!(type==='image'&&/^\/uploads\/website\/[a-zA-Z0-9_.-]+$/.test(value))){
      try{const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password)throw Error();}catch{throw error(label);}
    }
  }
  if(type==='time'&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))throw error(label);
  if(type==='datetime'&&value&&(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)||!Number.isFinite(Date.parse(value+'+07:00'))))throw error(label);
  if(type==='date'&&value&&(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))))throw error(label);
  if(type==='days'&&value&&(!/^[0-6](,[0-6])*$/.test(value)||new Set(value.split(',')).size!==value.split(',').length))throw error(label);
  if(type==='reminders'&&value&&(!/^\d{1,2}(,\d{1,2})*$/.test(value)||value.split(',').some(x=>Number(x)>90)||new Set(value.split(',')).size!==value.split(',').length))throw error(label);
  if(['faq','steps'].includes(type)&&value){
    let list;try{list=JSON.parse(value);}catch{throw error(label);}
    if(!Array.isArray(list)||list.length>60)throw error(label);
    const valid=list.every(item=>item&&typeof item==='object'&&(type==='faq'?typeof item.q==='string'&&item.q.trim()&&item.q.length<=300&&typeof item.a==='string'&&item.a.trim()&&item.a.length<=3000&&['order','account','warranty'].includes(item.category)&&typeof item.visible==='boolean':typeof item.title==='string'&&item.title.trim()&&item.title.length<=150&&typeof item.desc==='string'&&item.desc.trim()&&item.desc.length<=1000));
    if(!valid)throw error(label);
    value=JSON.stringify(list.map(item=>type==='faq'?{q:item.q.trim(),a:item.a.trim(),category:item.category,visible:item.visible}:{title:item.title.trim(),desc:item.desc.trim()}));
  }
  if(type==='text'&&value.length>300)throw error(label);
  if(key==='site_name'&&!value)throw error(label);
  if(type==='textarea'&&value.length>10000)throw error(label);
  return value;
}
export async function getWebsiteSettings({transaction}={}){
  const rows=await Setting.findAll({where:{key:keys},attributes:['key','value','type'],transaction});
  return {...defaults,...Object.fromEntries(rows.filter(row=>keys.includes(row.key)&&row.type!=='secret').map(row=>[row.key,row.value]))};
}
export function isScheduled(settings,prefix,now=Date.now()){
  return settings[prefix+'_enabled']==='true'&&(!settings[prefix+'_start']||Date.parse(settings[prefix+'_start']+'+07:00')<=now)&&(!settings[prefix+'_end']||Date.parse(settings[prefix+'_end']+'+07:00')>now);
}
