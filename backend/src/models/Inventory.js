import { DataTypes } from 'sequelize';
import { sequelize } from '../config.js';
import { common } from './options.js';

export const Inventory = sequelize.define('Inventory', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  type: { type: DataTypes.ENUM('ACCOUNT', 'LICENSE_KEY', 'INVITE_LINK', 'MANUAL_DELIVERY'), allowNull: false, defaultValue: 'ACCOUNT' },
  loginEmail: { type: DataTypes.STRING(190) },
  loginUsername: { type: DataTypes.STRING(190) },
  encryptedPassword: { type: DataTypes.TEXT },
  encryptedActivationCode: { type: DataTypes.TEXT },
  encryptedRecoveryInfo: { type: DataTypes.TEXT },
  additionalInformation: { type: DataTypes.TEXT },
  status: { type: DataTypes.ENUM('AVAILABLE', 'RESERVED', 'SOLD', 'DISABLED'), allowNull: false, defaultValue: 'AVAILABLE' },
  assignedAt: { type: DataTypes.DATE },
  expiresAt: { type: DataTypes.DATE },
}, { ...common, tableName: 'inventories', indexes: [{ fields: ['packageId', 'status'] }, { fields: ['orderId'] }, { fields: ['assignedUserId'] }] });
