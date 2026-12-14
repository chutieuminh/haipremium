import { DataTypes } from 'sequelize';
import { sequelize } from '../config.js';
import { common } from './options.js';

export const RefreshToken = sequelize.define('RefreshToken', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  tokenHash: { type: DataTypes.STRING(64), allowNull: false, unique: true },
  previousTokenHash: { type: DataTypes.STRING(64), allowNull: true },
  rotatedAt: { type: DataTypes.DATE, allowNull: true },
  expiresAt: { type: DataTypes.DATE, allowNull: false },
  revokedAt: { type: DataTypes.DATE },
}, { ...common, tableName: 'refresh_tokens', indexes: [{ fields: ['expiresAt'] }] });
