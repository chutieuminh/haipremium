import { AuditLog } from "../models.js";
import { env } from "../config.js";

const SECRET_KEY_RE = /password|secret|token|hash|credential/i;

const normalizeAuditValue = (value) => {
  if (value === undefined || value === null || value === "") return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    return trimmed.length > 300 ? `${trimmed.slice(0, 297)}...` : trimmed;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 30).map((item) => normalizeAuditValue(item));
  }
  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SECRET_KEY_RE.test(k)) continue;
      out[k] = normalizeAuditValue(v);
    }
    return out;
  }
  return String(value);
};

const valuesEqual = (a, b) => {
  if (a === b) return true;
  if (a == null && b == null) return true;
  if (typeof a === "number" || typeof b === "number") {
    if (a != null && b != null && Number(a) === Number(b)) return true;
  }
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
};

export const toPlainAuditRecord = (record) => {
  if (!record || typeof record !== "object") return {};
  return typeof record.get === "function" ? record.get({ plain: true }) : { ...record };
};

export const buildFieldChanges = (before = {}, after = {}, fields = null) => {
  const plainBefore = toPlainAuditRecord(before);
  const plainAfter = toPlainAuditRecord(after);
  const keys = Array.isArray(fields)
    ? fields
    : [...new Set([...Object.keys(plainBefore), ...Object.keys(plainAfter)])];
  const changes = {};
  for (const key of keys) {
    if (SECRET_KEY_RE.test(key)) continue;
    const prev = normalizeAuditValue(plainBefore[key]);
    const next = normalizeAuditValue(plainAfter[key]);
    if (!valuesEqual(prev, next)) {
      changes[key] = { from: prev, to: next };
    }
  }
  return changes;
};

export const pickAuditSnapshot = (source = {}, fields = []) => {
  const plainSource = toPlainAuditRecord(source);
  const out = {};
  for (const key of fields) {
    if (SECRET_KEY_RE.test(key)) continue;
    const val = normalizeAuditValue(plainSource[key]);
    if (val !== null) out[key] = val;
  }
  return out;
};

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
      metadata: { ...metadata, actorRole: req.user?.role || null, actorIsSuperAdmin: req.user?.role === "admin" && req.user?.adminPermissions === null },
      ipAddress: req.ip,
    });
  } catch (error) {
    if (env.nodeEnv !== "production")
      console.error("Audit log failed:", error.message);
  }
};
