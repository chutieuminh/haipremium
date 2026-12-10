import { DataTypes } from 'sequelize';
import { sequelize } from '../config.js';
import { common } from './options.js';

export const ProductImage = sequelize.define('ProductImage', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  url: { type: DataTypes.STRING(255), allowNull: false },
  altText: { type: DataTypes.STRING(255) },
  sortOrder: { type: DataTypes.INTEGER, defaultValue: 0 },
}, { ...common, tableName: 'product_images' });
