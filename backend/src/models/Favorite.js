import { DataTypes } from 'sequelize';
import { sequelize } from '../config.js';
import { common } from './options.js';

export const Favorite = sequelize.define('Favorite', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
}, { ...common, tableName: 'favorites', indexes: [{ unique: true, fields: ['userId', 'productId'] }] });
