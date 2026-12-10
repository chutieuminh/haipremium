import { DataTypes } from 'sequelize';
import { sequelize } from '../config.js';
import { common } from './options.js';

export const SupportRequest = sequelize.define('SupportRequest', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  subject: { type: DataTypes.STRING(190), allowNull: false },
  message: { type: DataTypes.TEXT, allowNull: false },
  status: { type: DataTypes.ENUM('open', 'in_progress', 'resolved', 'closed'), allowNull: false, defaultValue: 'open' },
  adminReply: { type: DataTypes.TEXT },
}, { ...common, tableName: 'support_requests', indexes: [{ fields: ['userId', 'status'] }] });
