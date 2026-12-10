import { AuditLog, User } from "../../models.js";

import { success } from '../../common/http.js';

import { pageParams } from "../../services/validation.js";

export const getAuditLogs = async (req, res) => {
  const { limit } = pageParams(req.query, 100);
  const logs = await AuditLog.findAll({ include: [{ model: User, as: 'actor', attributes: ['id', 'fullName', 'email'] }], order: [['createdAt', 'DESC']], limit });
  return success(res, logs);
};
