import { DataTypes } from 'sequelize';
import { sequelize } from '../config.js';
import { common } from './options.js';

export const Category = sequelize.define('Category', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  code: { type: DataTypes.STRING(40), allowNull: false, unique: true },
  name: { type: DataTypes.STRING(120), allowNull: false },
  slug: { type: DataTypes.STRING(150), allowNull: false, unique: true },
  description: { type: DataTypes.TEXT },
  icon: { type: DataTypes.STRING(80) },
  accent: { type: DataTypes.STRING(20), defaultValue: '#1689D8' },
  isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
}, { ...common, tableName: 'categories', indexes: [{ fields: ['isActive'] }] });
