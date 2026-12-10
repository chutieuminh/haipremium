import { literal } from 'sequelize';

// Each completed order item contributes its quantity once. Never trust the
// imported products.soldCount counter (it may contain marketing/demo values).
export const completedSales = literal(`(SELECT COALESCE(SUM(oi.quantity), 0)
  FROM order_items AS oi INNER JOIN orders AS o ON o.id = oi.orderId
  WHERE oi.productId = Product.id AND o.orderStatus = 'completed')`);
export const actualSalesAttributes = { include: [[completedSales, 'actualSoldCount']] };
