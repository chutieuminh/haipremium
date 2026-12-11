import { DataTypes } from 'sequelize';
import { sequelize } from '../config.js';
import { common } from './options.js';

export const ProductPackage = sequelize.define('ProductPackage', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  name: { type: DataTypes.STRING(200), allowNull: false },
  duration: { type: DataTypes.STRING(80), allowNull: false },
  sortOrder: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
  warrantyMode: { type: DataTypes.ENUM('none','days','full'), allowNull: true },
  sharedUsers: { type: DataTypes.STRING(40), allowNull: true },
  components: { type: DataTypes.JSON, allowNull: true },
  accountType: { type: DataTypes.ENUM('Tài khoản riêng', 'Tài khoản dùng chung', 'Nâng cấp chính chủ', 'Mã kích hoạt', 'Thành viên nhóm'), allowNull: false },
  description: { type: DataTypes.TEXT },
  originalPrice: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
  costPrice: { type: DataTypes.DECIMAL(12, 2), allowNull: true },
  salePrice: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
  stock: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
  warrantyDays: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 30 },
  isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
}, { ...common, tableName: 'product_packages', paranoid: true, indexes: [{ fields: ['productId', 'isActive'] }] });
