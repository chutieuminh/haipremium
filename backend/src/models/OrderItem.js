import { DataTypes } from 'sequelize';
import { sequelize } from '../config.js';
import { common } from './options.js';

export const OrderItem = sequelize.define('OrderItem', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  productName: { type: DataTypes.STRING(180), allowNull: false },
  productSlug: { type: DataTypes.STRING(190), allowNull: false },
  packageName: { type: DataTypes.STRING(200), allowNull: false },
  accountType: { type: DataTypes.STRING(80), allowNull: false },
  components: { type: DataTypes.JSON, allowNull: true },
  durationSnapshot: { type: DataTypes.STRING(80), allowNull: true },
  warrantyDaysSnapshot: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  warrantyModeSnapshot: { type: DataTypes.STRING(10), allowNull: true },
  activatedAt: { type: DataTypes.DATE, allowNull: true },
  expiresAt: { type: DataTypes.DATE, allowNull: true },
  warrantyExpiresAt: { type: DataTypes.DATE, allowNull: true },
  unitCostSnapshot: { type: DataTypes.DECIMAL(12, 2), allowNull: true },
  unitPrice: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  quantity: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  lineTotal: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
}, { ...common, tableName: 'order_items', indexes: [{ fields: ['orderId'] }, { fields: ['productId'] }, {name:'hp_order_items_expiry',fields:['expiresAt']}] });
