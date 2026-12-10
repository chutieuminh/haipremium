import { DataTypes } from 'sequelize';
import { sequelize } from '../config.js';
import { common } from './options.js';

export const CartItem = sequelize.define('CartItem', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  quantity: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 1, validate: { min: 1 } },
}, { ...common, tableName: 'cart_items', indexes: [{ unique: true, name: 'hp_cart_single', fields: ['cartId'] }, { unique: true, fields: ['cartId', 'packageId'] }] });
