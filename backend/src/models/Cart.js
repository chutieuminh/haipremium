import { DataTypes } from 'sequelize';
import { sequelize } from '../config.js';
import { common } from './options.js';

export const Cart = sequelize.define('Cart', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
}, { ...common, tableName: 'carts', indexes: [{ unique: true, fields: ['userId'] }] });
