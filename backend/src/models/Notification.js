import { DataTypes } from 'sequelize';
import { sequelize } from '../config.js';
import { common } from './options.js';

export const Notification = sequelize.define('Notification', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  type: { type: DataTypes.ENUM('order', 'system'), allowNull: false, defaultValue: 'system' },
  title: { type: DataTypes.STRING(190), allowNull: false },
  message: { type: DataTypes.STRING(500), allowNull: false },
  link: { type: DataTypes.STRING(255) },
  isRead: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  readAt: { type: DataTypes.DATE },
}, { ...common, tableName: 'notifications', indexes: [{ fields: ['userId', 'isRead', 'createdAt'] }, { fields: ['userId', 'type', 'createdAt'] }] });
