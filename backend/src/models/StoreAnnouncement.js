import { DataTypes } from 'sequelize';
import { sequelize } from '../config.js';
import { common } from './options.js';

export const StoreAnnouncement = sequelize.define('StoreAnnouncement', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  title: { type: DataTypes.STRING(200), allowNull: false },
  message: { type: DataTypes.TEXT, allowNull: false },
  type: { type: DataTypes.ENUM('general', 'promotion', 'policy'), allowNull: false, defaultValue: 'general' },
  status: { type: DataTypes.ENUM('draft', 'published', 'paused'), allowNull: false, defaultValue: 'draft' },
  startsAt: { type: DataTypes.DATE },
  endsAt: { type: DataTypes.DATE },
  buttonLabel: { type: DataTypes.STRING(80) },
  buttonUrl: { type: DataTypes.STRING(500) },
  displayFrequency: { type: DataTypes.ENUM('once', 'session'), allowNull: false, defaultValue: 'once' },
}, {
  ...common,
  tableName: 'store_announcements',
  indexes: [{ fields: ['status', 'startsAt', 'endsAt'] }],
});
