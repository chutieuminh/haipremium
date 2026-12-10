import { AuditLog } from "../models.js";
import { env } from "../config.js";

export const audit = async (
  req,
  action,
  entityType,
  entityId,
  metadata = {},
) => {
  try {
    await AuditLog.create({
      actorUserId: req.user?.id || null,
      action,
      entityType,
      entityId: entityId ? String(entityId) : null,
      metadata,
      ipAddress: req.ip,
    });
  } catch (error) {
    if (env.nodeEnv !== "production")
      console.error("Audit log failed:", error.message);
  }
};
