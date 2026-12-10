import { DataTypes } from 'sequelize';
import { sequelize } from '../config.js';
import { common } from './options.js';

export const Order = sequelize.define('Order', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  orderCode: { type: DataTypes.STRING(40), allowNull: false, unique: true },
  customerName: { type: DataTypes.STRING(120), allowNull: false },
  customerEmail: { type: DataTypes.STRING(190), allowNull: false },
  customerPhone: { type: DataTypes.STRING(30), allowNull: false },
  note: { type: DataTypes.TEXT },
  subtotal: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  discountAmount: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
  total: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  orderStatus: { type: DataTypes.ENUM('pending', 'pending_payment', 'payment_review', 'paid', 'processing', 'completed', 'cancelled', 'refunded'), allowNull: false, defaultValue: 'pending' },
  internalNote: { type: DataTypes.TEXT },
  completedAt: { type: DataTypes.DATE },
  renewalItemId: { type: DataTypes.INTEGER.UNSIGNED },
  renewalOrderCode: { type: DataTypes.STRING(40) },
}, { ...common, tableName: 'orders', indexes: [{ fields: ['userId', 'createdAt'] }, { fields: ['orderStatus'] }, { fields: ['createdAt'] }, { name: 'hp_orders_expiry', fields: ['orderStatus', 'createdAt', 'orderCode'] }, { name: 'hp_orders_renewal', fields: ['userId', 'renewalItemId', 'orderStatus'] }] });
