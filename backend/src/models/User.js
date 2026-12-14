import { DataTypes } from 'sequelize';
import { sequelize } from '../config.js';
import { common } from './options.js';

export const User = sequelize.define('User', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  fullName: { type: DataTypes.STRING(120), allowNull: false },
  email: { type: DataTypes.STRING(190), allowNull: false, unique: true, validate: { isEmail: true } },
  googleSubject: { type: DataTypes.STRING(255).BINARY, allowNull: true, unique: 'hp_users_google_subject' },
  adminPermissions: { type: DataTypes.JSON, allowNull: true },
  phone: { type: DataTypes.STRING(30) },
  passwordHash: { type: DataTypes.STRING(255), allowNull: false },
  registrationPending: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  internalNote: { type: DataTypes.TEXT, allowNull: true },
  avatar: { type: DataTypes.STRING(255) },
  role: { type: DataTypes.ENUM('customer', 'admin'), allowNull: false, defaultValue: 'customer' },
  status: { type: DataTypes.ENUM('active', 'blocked'), allowNull: false, defaultValue: 'active' },
}, { ...common, tableName: 'users', indexes: [{ fields: ['role', 'status'] }] });
