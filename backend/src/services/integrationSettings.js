import { Setting } from '../models.js';
import { AppError } from '../common/http.js';

export const defaults = { telegram:{orders:true,renewals:true,support:true,heading:''},google:{login:true,registration:true} };
export function parseIntegrationSettings(rows) {
  const result=structuredClone(defaults);
  for(const row of rows) {
    const provider=row.key.replace('integration_','');
    if(!Object.hasOwn(result,provider))continue;
    const value=JSON.parse(row.value);
    for(const key of Object.keys(result[provider])) {
      if(typeof value[key]===typeof result[provider][key])result[provider][key]=value[key];
    }
  }
  return result;
}
export async function getIntegrationSettings(){
  const rows=await Setting.findAll({where:{key:['integration_telegram','integration_google']},attributes:['key','value']});
  return parseIntegrationSettings(rows);
}
export function validateIntegrationSettings(provider,value){
  const schema=defaults[provider];
  if(!Object.hasOwn(defaults,provider)||!value||typeof value!=='object'||Array.isArray(value))throw new AppError('Cấu hình không hợp lệ.',422);
  const result={};
  for(const key of Object.keys(schema)){
    if(typeof value[key]!==typeof schema[key])throw new AppError('Cấu hình không hợp lệ.',422);
    result[key]=key==='heading'?value[key].trim():value[key];
  }
  if(provider==='telegram'&&result.heading.length>120)throw new AppError('Tiêu đề tối đa 120 ký tự.',422);
  return result;
}
export async function saveIntegrationSettings(provider,value){
  const config=validateIntegrationSettings(provider,value);
  await Setting.upsert({key:'integration_'+provider,value:JSON.stringify(config),type:'json'});
  return config;
}
