import { getIntegrationSettings } from './integrationSettings.js';
import { audit } from '../common/audit.js';
import { Op } from 'sequelize';
import { Order, OrderItem } from '../models.js';
import { sendTelegram, orderTelegramText, telegramAdminUrl } from './telegram.js';

export function nextTelegramAttempt(attempts, now = new Date()) {
  return new Date(now.getTime() + Math.min(3600, 30 * 2 ** Math.min(attempts, 7)) * 1000);
}

// A conditional update claims each attempt across server instances. A crash releases
// the lease automatically. Telegram does not support idempotency keys, so delivery
// is at-least-once, with the order code available for deduplication by admins.
export async function flushTelegramOrders({ now = new Date(), send = sendTelegram } = {}) {
  if (!process.env.TELEGRAM_BOT_TOKEN?.trim() || !process.env.TELEGRAM_CHAT_ID?.trim()) return;
  const {telegram}=await getIntegrationSettings();
  if(!telegram.orders&&!telegram.renewals)return;
  const due = { telegramPending: true, telegramNextAttemptAt: { [Op.lte]: now } };
  const filter=telegram.orders&&telegram.renewals?{}:telegram.orders?{renewalOrderCode:null}:{renewalOrderCode:{[Op.ne]:null}};
  const candidates = await Order.findAll({ where: {...due,...filter}, attributes: ['id', 'telegramAttempts'], order: [['telegramNextAttemptAt', 'ASC']], limit: 20 });
  for (const candidate of candidates) {
    const attempts = Number(candidate.telegramAttempts || 0) + 1;
    const lease = new Date(Date.now() + 120000);
    const [claimed] = await Order.update({ telegramNextAttemptAt: lease, telegramAttempts: attempts }, {
      where: { id: candidate.id, ...due },
    });
    if (!claimed) continue;
    const owned = { id: candidate.id, telegramPending: true, telegramAttempts: attempts };
    try {
      const order = await Order.findByPk(candidate.id, { include: [{ model: OrderItem, as: 'items' }] });
      if (!order) continue;
      let delivery={};
      const sent = await send(orderTelegramText(order,telegram.heading), { html: true, adminUrl: telegramAdminUrl(),onResult:result=>{delivery=result;} });
      await Order.update(sent
        ? { telegramPending: false, telegramNextAttemptAt: null }
        : { telegramNextAttemptAt: nextTelegramAttempt(attempts) }, { where: owned });
      await audit({},sent?'TELEGRAM_SENT':'TELEGRAM_FAILED','Order',candidate.id,{attempt:attempts,event:order.renewalOrderCode?'renewal':'order',reference:order.orderCode,...delivery});
    } catch {
      await Order.update({ telegramNextAttemptAt: nextTelegramAttempt(attempts) }, { where: owned });
      await audit({},'TELEGRAM_FAILED','Order',candidate.id,{attempt:attempts});
    }
  }
}
