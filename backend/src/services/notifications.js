import { getWebsiteSettings } from './websiteSettings.js';
import { sequelize } from '../config.js';
import { Notification } from '../models.js';

export const notificationDDL = `CREATE TABLE IF NOT EXISTS \`notifications\` (
  \`id\` int unsigned NOT NULL AUTO_INCREMENT,
  \`userId\` int unsigned NOT NULL,
  \`type\` enum('order','system') NOT NULL DEFAULT 'system',
  \`title\` varchar(190) NOT NULL,
  \`message\` varchar(500) NOT NULL,
  \`link\` varchar(255) DEFAULT NULL,
  \`isRead\` tinyint(1) NOT NULL DEFAULT 0,
  \`readAt\` datetime DEFAULT NULL,
  \`createdAt\` datetime NOT NULL,
  \`updatedAt\` datetime NOT NULL,
  PRIMARY KEY (\`id\`),
  KEY \`notifications_user_read_created\` (\`userId\`,\`isRead\`,\`createdAt\`),
  KEY \`notifications_user_type_created\` (\`userId\`,\`type\`,\`createdAt\`),
  CONSTRAINT \`notifications_user_fk\` FOREIGN KEY (\`userId\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

// Old installations may already have the compatible notifications table.
export async function ensureNotificationTable() {
  try { await sequelize.query('SELECT 1 FROM notifications LIMIT 0'); }
  catch (error) {
    if ((error.original?.code || error.parent?.code) !== 'ER_NO_SUCH_TABLE') throw error;
    await sequelize.query(notificationDDL);
  }
}
export const notify = (userId, type, title, message, link, transaction) =>
  Notification.create({userId,type,title,message,link,isRead:false}, {transaction});
export async function notifyOrder(order, event, transaction) {
  const descriptions = {
    created: ['Đã ghi nhận đơn hàng', 'Đơn hàng đã được ghi nhận. Hải Premium sẽ liên hệ xác nhận.'],
    processing: ['Đơn hàng đang xử lý', 'Đơn hàng đang được Hải Premium xử lý.'],
    completed: ['Đơn hàng hoàn thành', 'Đơn hàng đã hoàn thành. Bạn có thể xem lịch sử hoặc yêu cầu hỗ trợ.'],
    cancelled: ['Đơn hàng đã hủy', 'Đơn hàng đã được hủy. Bạn có thể gửi yêu cầu hỗ trợ nếu cần.'],
  };
  const [title,defaultMessage] = descriptions[event];
  let message=defaultMessage;
  try {const settings=await getWebsiteSettings({transaction});message=settings['notify_order_'+event]||defaultMessage;}catch{}
  message=String(message).slice(0,440);
  return notify(order.userId,'order',title,`${order.orderCode}: ${message}`,`/orders?order=${encodeURIComponent(order.orderCode)}`,transaction);
}
export const notifySupport = (request,transaction) => notify(request.userId,'system','Cập nhật yêu cầu hỗ trợ',`Yêu cầu #${request.id} đã được cập nhật. Xem phản hồi trong trang tài khoản.`, '/account?tab=support',transaction);
