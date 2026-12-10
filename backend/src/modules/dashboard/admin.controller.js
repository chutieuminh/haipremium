import { Op, fn, col } from 'sequelize';

import { Order, OrderItem, Product, User } from "../../models.js";

import { numberValue, serializeOrder, serializeProduct } from '../../common/serializers.js';
import { success } from '../../common/http.js';

import { productInclude, orderInclude } from "../admin-shared.js";

export const getDashboard = async (_req, res) => {
  const now = new Date();
  const localDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(now);
  const startOfDay = new Date(localDate + 'T00:00:00+07:00');
  const startOfMonth = new Date(localDate.slice(0,7) + '-01T00:00:00+07:00');
  const [todayRevenue, monthRevenue, totalOrders, todayOrders, pendingOrders, completedOrders, customers, newCustomers, recentOrders] = await Promise.all([
    Order.sum('total', { where: { orderStatus: 'completed', completedAt: { [Op.gte]: startOfDay } } }),
    Order.sum('total', { where: { orderStatus: 'completed', completedAt: { [Op.gte]: startOfMonth } } }),
    Order.count(),
    Order.count({ where: { createdAt: { [Op.gte]: startOfDay } } }),
    Order.count({ where: { orderStatus: { [Op.in]: ['pending', 'pending_payment', 'payment_review', 'paid', 'processing'] } } }),
    Order.count({ where: { orderStatus: 'completed' } }),
    User.count({ where: { role: 'customer' } }),
    User.count({ where: { role: 'customer', createdAt: { [Op.gte]: startOfDay } } }),
    Order.findAll({ include: orderInclude, order: [['createdAt', 'DESC']], limit: 8 }),
  ]);

  const [topProductSales, revenueRows] = await Promise.all([OrderItem.findAll({
    attributes: ['productId', [fn('SUM', col('quantity')), 'soldCount']],
    include: [
      { model: Order, as: 'order', attributes: [], where: { orderStatus: 'completed' }, required: true },
      { model: Product, as: 'product', attributes: [], required: true },
    ],
    group: ['productId'],
    order: [[fn('SUM', col('quantity')), 'DESC']],
    limit: 5,
    raw: true,
  }), Order.findAll({
    attributes: [[fn('DATE', col('completedAt')), 'date'], [fn('SUM', col('total')), 'revenue']],
    where: { orderStatus: 'completed', completedAt: { [Op.gte]: new Date(now.getTime() - 30 * 86400000) } },
    group: [fn('DATE', col('completedAt'))],
    order: [[fn('DATE', col('completedAt')), 'ASC']],
    raw: true,
  })]);
  const soldCounts = new Map(topProductSales.map((row) => [Number(row.productId), Number(row.soldCount)]));
  const topProductRows = soldCounts.size
    ? await Product.findAll({ where: { id: { [Op.in]: [...soldCounts.keys()] } }, include: productInclude })
    : [];
  const topProducts = topProductRows
    .sort((a, b) => (soldCounts.get(Number(b.id)) || 0) - (soldCounts.get(Number(a.id)) || 0))
    .map((product) => ({ ...serializeProduct(product), soldCount: soldCounts.get(Number(product.id)) || 0 }));

  return success(res, {
    stats: {
      todayRevenue: numberValue(todayRevenue), monthRevenue: numberValue(monthRevenue), totalOrders, todayOrders,
      pendingOrders, completedOrders, customers, newCustomers,
    },
    revenueChart: revenueRows.map((row) => ({ date: row.date, revenue: numberValue(row.revenue) })),
    recentOrders: recentOrders.map((order) => serializeOrder(order)),
    topProducts,
  });
};
