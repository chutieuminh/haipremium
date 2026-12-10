import { DataTypes } from 'sequelize';
import { sequelize } from '../config.js';
import { common } from './options.js';

export const SupportAttachment = sequelize.define('SupportAttachment', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  mimeType: { type: DataTypes.STRING(30), allowNull: false },
  byteSize: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  content: { type: DataTypes.BLOB('medium'), allowNull: false },
}, { ...common, updatedAt: false, tableName: 'support_attachments', indexes: [{ fields: ['requestId'] }] });
