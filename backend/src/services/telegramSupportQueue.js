import { Op } from 'sequelize';
import { SupportRequest } from '../models.js';
import { getIntegrationSettings } from './integrationSettings.js';
import { sendTelegram, supportTelegramText } from './telegram.js';
import { nextTelegramAttempt } from './telegramOrderQueue.js';
import { audit } from '../common/audit.js';

export async function flushTelegramSupport({now=new Date(),send=sendTelegram}={}){
  if(!process.env.TELEGRAM_BOT_TOKEN?.trim()||!process.env.TELEGRAM_CHAT_ID?.trim())return;
  const {telegram}=await getIntegrationSettings();
  if(!telegram.support)return;
  const due={telegramPending:true,telegramNextAttemptAt:{[Op.lte]:now}};
  const rows=await SupportRequest.findAll({where:due,attributes:['id','telegramAttempts'],order:[['telegramNextAttemptAt','ASC']],limit:20});
  for(const row of rows){
    const attempts=Number(row.telegramAttempts||0)+1;
    const [claimed]=await SupportRequest.update({telegramAttempts:attempts,telegramNextAttemptAt:new Date(Date.now()+120000)},{where:{id:row.id,...due}});
    if(!claimed)continue;
    const owned={id:row.id,telegramPending:true,telegramAttempts:attempts};
    let sent=false,delivery={};
    try{sent=await send(supportTelegramText(row,telegram.heading),{onResult:result=>{delivery=result;}});}catch{}
    await SupportRequest.update(sent?{telegramPending:false,telegramNextAttemptAt:null}:{telegramNextAttemptAt:nextTelegramAttempt(attempts)},{where:owned});
    await audit({},sent?'TELEGRAM_SENT':'TELEGRAM_FAILED','SupportRequest',row.id,{attempt:attempts,event:'support',...delivery});
  }
}
