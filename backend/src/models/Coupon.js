import { DataTypes } from 'sequelize';
import { sequelize } from '../config.js';
import { common } from './options.js';

export const Coupon = sequelize.define('Coupon', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  code: { type: DataTypes.STRING(60), allowNull: false, unique: true },
  description: { type: DataTypes.STRING(500) },
  discountType: { type: DataTypes.ENUM('PERCENTAGE', 'FIXED_AMOUNT'), allowNull: false },
  discountValue: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  minimumOrderValue: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
  maximumDiscount: { type: DataTypes.DECIMAL(12, 2) },
  usageLimit: { type: DataTypes.INTEGER.UNSIGNED },
  usageLimitPerUser: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 1 },
  usedCount: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
  startDate: { type: DataTypes.DATE },
  endDate: { type: DataTypes.DATE },
  isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
}, { ...common, tableName: 'coupons', indexes: [{ fields: ['isActive', 'startDate', 'endDate'] }] });
