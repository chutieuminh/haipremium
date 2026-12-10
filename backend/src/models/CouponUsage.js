import { DataTypes } from 'sequelize';
import { sequelize } from '../config.js';
import { common } from './options.js';

export const CouponUsage = sequelize.define('CouponUsage', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  discountAmount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
}, { ...common, tableName: 'coupon_usages', indexes: [{ unique: true, name: 'hp_coupon_order', fields: ['orderId'] }, { fields: ['couponId', 'userId'] }] });
