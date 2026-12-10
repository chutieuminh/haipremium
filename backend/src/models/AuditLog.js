import { DataTypes } from 'sequelize';
import { sequelize } from '../config.js';
import { common } from './options.js';

export const AuditLog = sequelize.define('AuditLog', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  action: { type: DataTypes.STRING(120), allowNull: false },
  entityType: { type: DataTypes.STRING(80) },
  entityId: { type: DataTypes.STRING(80) },
  metadata: { type: DataTypes.JSON },
  ipAddress: { type: DataTypes.STRING(80) },
}, { ...common, tableName: 'audit_logs', updatedAt: false, indexes: [{ fields: ['action'] }, { fields: ['createdAt'] }] });
