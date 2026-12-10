import { DataTypes } from 'sequelize';
import { sequelize } from '../config.js';
import { common } from './options.js';

export const Product = sequelize.define('Product', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  name: { type: DataTypes.STRING(180), allowNull: false },
  sortOrder: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
  slug: { type: DataTypes.STRING(190), allowNull: false, unique: true },
  shortDescription: { type: DataTypes.STRING(500) },
  description: { type: DataTypes.TEXT('long') },
  logo: { type: DataTypes.STRING(255) },
  originalPrice: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
  basePrice: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
  status: { type: DataTypes.ENUM('active', 'inactive'), allowNull: false, defaultValue: 'active' },
  isFeatured: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  isBestSeller: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  warrantyDescription: { type: DataTypes.TEXT },
  usageInstructions: { type: DataTypes.TEXT },
  terms: { type: DataTypes.TEXT },
  features: { type: DataTypes.JSON },
  badge: { type: DataTypes.STRING(80) },
  soldCount: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
  viewCount: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
  averageRating: { type: DataTypes.DECIMAL(3, 2), defaultValue: 0 },
  reviewCount: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
  seoTitle: { type: DataTypes.STRING(190) },
  seoDescription: { type: DataTypes.STRING(500) },
}, {
  ...common,
  tableName: 'products',
  paranoid: true,
  indexes: [
    { fields: ['status'] }, { fields: ['isFeatured'] },
    { fields: ['isBestSeller'] }, { fields: ['createdAt'] }, { fields: ['categoryId', 'status'] },
  ],
});
