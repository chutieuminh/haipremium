import { sendRenewalReminders } from './renewalReminders.js';
import { getWebsiteSettings } from './websiteSettings.js';
import { Op } from 'sequelize';
import { sequelize } from '../config.js';
import { Order, PasswordResetToken, RefreshToken } from '../models.js';
import { transitionOrder } from './orders.js';
import { flushTelegramOrders } from './telegramOrderQueue.js';

export const reservationHours = () => {
  const hours = Number(process.env.ORDER_RESERVATION_HOURS ?? 24);
  return Number.isFinite(hours) && hours >= 1 && hours <= 720 ? hours : 24;
};
export async function expireReservations(now = new Date()) {
  const config=await getWebsiteSettings();
  const hours=Number(config.order_expiry_hours);
  if(hours===0)return 0;
  const cutoff = new Date(now.getTime() - (Number.isFinite(hours)?hours:reservationHours()) * 3600000);
  const candidates = await Order.findAll({ attributes: ['id'], where: {
    orderStatus: 'pending', orderCode: { [Op.like]: 'HPQ%' }, createdAt: { [Op.lte]: cutoff }
  }, order: [['createdAt','ASC']], limit: 100 });
  let expired = 0;
  for (const { id } of candidates) {
    await sequelize.transaction(async transaction => {
      const order = await Order.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!order || order.orderStatus !== 'pending' || !order.orderCode.startsWith('HPQ') || new Date(order.createdAt) > cutoff) return;
      await transitionOrder(order, 'cancelled', transaction);
      expired++;
    });
  }
  return expired;
}
export const startMaintenance = () => {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await expireReservations();
      await sendRenewalReminders();
      await RefreshToken.destroy({ where: { expiresAt: { [Op.lt]: new Date(Date.now() - 7 * 86400000) } }, limit: 1000 });
      await PasswordResetToken.destroy({ where: { [Op.or]: [{ expiresAt: { [Op.lt]: new Date(Date.now() - 86400000) } }, { usedAt: { [Op.lt]: new Date(Date.now() - 86400000) } }] }, limit: 1000 });
    } catch (error) { console.error('Maintenance failed:', error.name); }
    finally { running = false; }
  };
  const timer = setInterval(run, 60000); timer.unref();
  let sending = false;
  const send = async () => {
    if (sending) return;
    sending = true;
    try { await flushTelegramOrders(); }
    catch (error) { console.error('Telegram queue failed:', error.name); }
    finally { sending = false; }
  };
  const telegramTimer = setInterval(send, 5000); telegramTimer.unref();
  void send();
  return () => { clearInterval(timer); clearInterval(telegramTimer); };
};
