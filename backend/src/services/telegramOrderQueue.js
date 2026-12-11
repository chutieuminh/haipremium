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
  const due = { telegramPending: true, telegramNextAttemptAt: { [Op.lte]: now } };
  const candidates = await Order.findAll({ where: due, attributes: ['id', 'telegramAttempts'], order: [['telegramNextAttemptAt', 'ASC']], limit: 20 });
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
      const sent = await send(orderTelegramText(order), { html: true, adminUrl: telegramAdminUrl() });
      await Order.update(sent
        ? { telegramPending: false, telegramNextAttemptAt: null }
        : { telegramNextAttemptAt: nextTelegramAttempt(attempts) }, { where: owned });
    } catch {
      await Order.update({ telegramNextAttemptAt: nextTelegramAttempt(attempts) }, { where: owned });
    }
  }
}
