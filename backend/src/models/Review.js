import { DataTypes } from 'sequelize';
import { sequelize } from '../config.js';
import { common } from './options.js';

export const Review = sequelize.define('Review', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  rating: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, validate: { min: 1, max: 5 } },
  content: { type: DataTypes.TEXT, allowNull: false },
  isVisible: { type: DataTypes.BOOLEAN, defaultValue: true },
}, { ...common, tableName: 'reviews', indexes: [{ unique: true, fields: ['orderItemId'] }, { fields: ['productId', 'isVisible'] }] });
