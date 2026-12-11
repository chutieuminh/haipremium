import { AppError } from './http.js';

export const ADMIN_PERMISSION_KEYS = [
  'dashboard',
  'orders',
  'services',
  'finance',
  'products',
  'packages',
  'coupons',
  'users',
  'support',
  'settings',
  'audit',
];

export const ADMIN_PERMISSION_SET = new Set(ADMIN_PERMISSION_KEYS);

export const parseRawPermissions = (value) => {
  if (value == null) return null;
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
};

export const sanitizeAdminPermissions = (input) => {
  const list = parseRawPermissions(input);
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const result = [];
  for (const item of list) {
    const key = String(item || '').trim();
    if (ADMIN_PERMISSION_SET.has(key) && !seen.has(key)) {
      seen.add(key);
      result.push(key);
    }
  }
  return result;
};

export const isSuperAdmin = (user) =>
  Boolean(user && user.role === 'admin' && user.adminPermissions === null);

export const getUserPermissions = (user) => {
  if (!user || user.role !== 'admin') return [];
  if (user.adminPermissions === null) return [...ADMIN_PERMISSION_KEYS];
  return sanitizeAdminPermissions(user.adminPermissions);
};

export const hasAdminPermission = (user, permission) => {
  if (!user || user.role !== 'admin') return false;
  if (user.adminPermissions === null) return true;
  if (!permission) return true;
  return getUserPermissions(user).includes(permission);
};

export const hasAnyAdminPermission = (user, permissions = []) => {
  if (!user || user.role !== 'admin') return false;
  if (user.adminPermissions === null) return true;
  if (!permissions.length) return true;
  const owned = new Set(getUserPermissions(user));
  return permissions.some((key) => owned.has(key));
};

export const requireSuperAdmin = (req, _res, next) => {
  if (!isSuperAdmin(req.user)) {
    return next(new AppError('Chỉ Super Admin mới có quyền thực hiện thao tác này.', 403));
  }
  return next();
};

export const requirePermission = (...allowedPermissions) => (req, _res, next) => {
  if (!hasAnyAdminPermission(req.user, allowedPermissions)) {
    return next(new AppError('Tài khoản quản trị của bạn chưa được cấp quyền truy cập mục này.', 403));
  }
  return next();
};
