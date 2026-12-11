import { Op } from 'sequelize';
import { AuditLog, User } from '../../models.js';
import { AppError, success } from '../../common/http.js';
import { isSuperAdmin, hasAdminPermission } from '../../common/permissions.js';
import { toPlainAuditRecord } from '../../common/audit.js';
import { escapeLike, pageParams } from '../../services/validation.js';
import { pageMeta } from '../admin-shared.js';

const VALID_ENTITY_TYPES = new Set([
  'Order',
  'Product',
  'ProductPackage',
  'Coupon',
  'User',
  'SupportRequest',
  'Setting',
]);

const CUSTOMER_SELF_ACTIONS = [
  'AUTH_REGISTER',
  'AUTH_LOGIN',
  'AUTH_LOGIN_FAILED',
  'AUTH_LOGIN_BLOCKED',
  'AUTH_LOGOUT',
  'AUTH_REFRESH_REUSE_DETECTED',
  'AUTH_PROFILE_UPDATED',
  'AUTH_PASSWORD_CHANGED',
  'AUTH_GOOGLE_LOGIN',
  'AUTH_GOOGLE_REGISTER',
  'AUTH_GOOGLE_LINKED',
  'AUTH_GOOGLE_LINK_FAILED',
  'AUTH_GOOGLE_BLOCKED',
  'ORDER_CREATED',
  'SENSITIVE_DELIVERY_VIEWED',
];

const parseDateBound = (raw, endOfDay = false) => {
  const value = String(raw || '').trim();
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new AppError('Định dạng ngày lọc nhật ký không hợp lệ (YYYY-MM-DD).', 422);
  }
  const base = new Date(`${value}T00:00:00+07:00`);
  if (Number.isNaN(base.getTime()) || new Date(base.getTime()+7*3600000).toISOString().slice(0,10) !== value) {
    throw new AppError('Ngày lọc nhật ký không hợp lệ.', 422);
  }
  return endOfDay ? new Date(base.getTime() + 86400000) : base;
};

function redactAuditFinance(value, req) {
  if (Array.isArray(value)) return value.map(item => redactAuditFinance(item, req));
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => {
      if (key === 'costPrice') return hasAdminPermission(req.user, 'packages') || hasAdminPermission(req.user, 'finance');
      if (['unitCostSnapshot', 'extraCost', 'knownProfit', 'profit', 'cost'].includes(key)) return hasAdminPermission(req.user, 'finance');
      return true;
    })
    .map(([key, item]) => [key, redactAuditFinance(item, req)]));
}

export async function getAuditLogs(req, res) {
  const page = pageParams(req.query, 30);
  const andConditions = [];

  const scope = req.query.scope === 'admin' ? 'admin' : 'all';
  if (scope === 'admin') {
    andConditions.push({
      [Op.or]: [
        { '$actor.role$': 'admin' },
        { action: { [Op.notIn]: CUSTOMER_SELF_ACTIONS } },
      ],
    });
  }

  if (req.query.actorId !== undefined && req.query.actorId !== '' && req.query.actorId !== 'all') {
    const actorId = Number(req.query.actorId);
    if (!Number.isSafeInteger(actorId) || actorId < 1) {
      throw new AppError('ID người thực hiện không hợp lệ.', 422);
    }
    andConditions.push({ actorUserId: actorId });
  }

  if (req.query.entityType && req.query.entityType !== 'all') {
    const entityType = String(req.query.entityType).trim();
    if (!VALID_ENTITY_TYPES.has(entityType)) {
      throw new AppError('Loại đối tượng lọc không hợp lệ.', 422);
    }
    andConditions.push({ entityType });
  }

  if (req.query.action && req.query.action !== 'all') {
    const action = String(req.query.action).trim();
    if (action.length <= 120) {
      andConditions.push({ action });
    }
  }

  const fromDate = parseDateBound(req.query.from, false);
  const toDate = parseDateBound(req.query.to, true);
  if (fromDate && toDate && fromDate >= toDate) {
    throw new AppError('Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.', 422);
  }
  if (fromDate || toDate) {
    const range = {};
    if (fromDate) range[Op.gte] = fromDate;
    if (toDate) range[Op.lt] = toDate;
    andConditions.push({ createdAt: range });
  }

  if (req.query.q) {
    const q = `%${escapeLike(req.query.q, 100)}%`;
    andConditions.push({
      [Op.or]: [
        { action: { [Op.like]: q } },
        { entityType: { [Op.like]: q } },
        { entityId: { [Op.like]: q } },
        { ipAddress: { [Op.like]: q } },
        { '$actor.email$': { [Op.like]: q } },
        { '$actor.fullName$': { [Op.like]: q } },
      ],
    });
  }

  const where = andConditions.length ? { [Op.and]: andConditions } : {};

  const [{ rows, count }, adminActors] = await Promise.all([
    AuditLog.findAndCountAll({
      where,
      include: [
        {
          model: User,
          as: 'actor',
          attributes: ['id', 'fullName', 'email', 'role', 'adminPermissions'],
          required: false,
        },
      ],
      order: [['createdAt', 'DESC'], ['id', 'DESC']],
      limit: page.limit,
      offset: page.offset,
      subQuery: false,
    }),
    User.findAll({
      where: { role: 'admin' },
      attributes: ['id', 'fullName', 'email', 'role', 'adminPermissions'],
      order: [['id', 'ASC']],
    }),
  ]);

  const serialized = rows.map((row) => {
    const plain = toPlainAuditRecord(row);
    if (plain.actor) {
      plain.actor = {
        id: plain.actor.id,
        fullName: plain.actor.fullName,
        email: plain.actor.email,
        role: plain.metadata?.actorRole || plain.actor.role,
        isSuperAdmin: plain.metadata?.actorRole ? plain.metadata.actorIsSuperAdmin === true : isSuperAdmin(plain.actor),
      };
    }
    plain.metadata = redactAuditFinance(plain.metadata, req);
    return plain;
  });

  const meta = {
    ...pageMeta(page, count),
    actors: adminActors.map((a) => ({
      id: a.id,
      fullName: a.fullName,
      email: a.email,
      isSuperAdmin: isSuperAdmin(a),
    })),
  };

  return success(res, serialized, '', 200, meta);
}
