import { DataTypes } from 'sequelize';
import { sequelize } from '../config.js';
import { common } from './options.js';

export const OrderDelivery = sequelize.define('OrderDelivery', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  deliveredAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  viewedAt: { type: DataTypes.DATE },
}, { ...common, tableName: 'order_deliveries', indexes: [{ unique: true, fields: ['inventoryId'] }, { fields: ['userId'] }] });
