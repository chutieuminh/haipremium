import bcrypt from 'bcryptjs';
import { Op } from 'sequelize';
import { sequelize } from '../../config.js';
import { Cart, PasswordResetToken, RefreshToken, User, Setting } from '../../models.js';
import { AppError, success } from '../../common/http.js';
import { audit, buildFieldChanges } from '../../common/audit.js';
import { clearRefreshCookie } from '../../common/tokens.js';
import { verifyStepUpPassword } from '../../common/stepUp.js';
import { getSystemControls, saveSystemControls, invalidateSystemControlsCache } from '../../services/systemControls.js';
import {
  ADMIN_PERMISSION_KEYS,
  getUserPermissions,
  isSuperAdmin,
  sanitizeAdminPermissions,
} from '../../common/permissions.js';
import {
  isValidEmailAddress,
  isValidPhoneNumber,
  isWithinBcryptLimit,
  normalizeEmailAddress,
  normalizePhoneNumber,
} from '../../services/validation.js';
import { assertUniquePhone } from '../auth/phone.service.js';

const isValidVietnamDateTime = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return false;
  const timestamp = Date.parse(`${value}:00+07:00`);
  return Number.isFinite(timestamp)
    && new Date(timestamp + 7 * 60 * 60 * 1000).toISOString().slice(0, 16) === value;
};

const serializeAdminAccount = (record) => {
  const plain = record.get ? record.get({ plain: true }) : { ...record };
  return {
    id: plain.id,
    fullName: plain.fullName,
    email: plain.email,
    phone: plain.phone || '',
    role: plain.role,
    status: plain.status,
    isSuperAdmin: isSuperAdmin(plain),
    adminPermissions: getUserPermissions(plain),
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

const countActiveSuperAdmins = (transaction, excludeUserId = null) => {
  const where = {
    role: 'admin',
    status: 'active',
    adminPermissions: { [Op.is]: null },
  };
  if (excludeUserId != null) {
    where.id = { [Op.ne]: excludeUserId };
  }
  return User.count({ where, transaction });
};

async function lockSuperActor(req, transaction) {
  const actor = await User.findByPk(req.user.id, { transaction, lock: transaction.LOCK.UPDATE });
  if (!actor || !isSuperAdmin(actor) || actor.status !== 'active' ||
      actor.passwordHash !== req.user.passwordHash) {
    throw new AppError('Quyền quản trị đã thay đổi. Vui lòng đăng nhập lại.', 403);
  }
  return actor;
}

const resolvePermissionPayload = ({ isSuperAdmin: superFlag, adminPermissions }) => {
  if (superFlag === true) return null;
  const sanitized = sanitizeAdminPermissions(adminPermissions);
  if (!sanitized.length) {
    throw new AppError('Vui lòng chọn ít nhất 1 quyền quản trị cho tài khoản Admin phụ.', 422);
  }
  return sanitized;
};

export const getAdmins = async (_req, res) => {
  const rows = await User.findAll({
    where: { role: 'admin' },
    attributes: { exclude: ['passwordHash', 'googleSubject'] },
    order: [['id', 'ASC']],
  });
  const list = rows
    .map(serializeAdminAccount)
    .sort((a, b) => Number(b.isSuperAdmin) - Number(a.isSuperAdmin) || a.id - b.id);

  const summary = {
    total: list.length,
    superAdmins: list.filter((item) => item.isSuperAdmin).length,
    subAdmins: list.filter((item) => !item.isSuperAdmin).length,
    blocked: list.filter((item) => item.status !== 'active').length,
    availablePermissions: ADMIN_PERMISSION_KEYS,
  };

  return success(res, list, 'Đã tải danh sách quản trị viên.', 200, { summary });
};

export const postAdmins = async (req, res) => {
  if (req.body.isSuperAdmin !== undefined && typeof req.body.isSuperAdmin !== 'boolean') throw new AppError('Giá trị quyền không hợp lệ.', 422);
  const nextPermissions = resolvePermissionPayload({
    isSuperAdmin: req.body.isSuperAdmin === true,
    adminPermissions: req.body.adminPermissions,
  });

  await verifyStepUpPassword(req, 'ADMIN_CREATE_OR_PROMOTE');

  // Mode A: Promote an existing customer account into an admin.
  if (req.body.promoteUserId !== undefined && req.body.promoteUserId !== null && req.body.promoteUserId !== '') {
    const targetId = Number(req.body.promoteUserId);
    if (!Number.isSafeInteger(targetId) || targetId < 1) {
      throw new AppError('ID khách hàng cần nâng cấp không hợp lệ.', 422);
    }

    const password = req.body.password;
    if (password !== undefined && (typeof password !== 'string' || password.length < 8 || !isWithinBcryptLimit(password))) throw new AppError('Mật khẩu mới phải từ 8 ký tự và tối đa 72 byte.', 422);
    const promotionHash = password ? await bcrypt.hash(password, 12) : null;
    const promoted = await sequelize.transaction(async (transaction) => {
      await lockSuperActor(req, transaction);
      const target = await User.findByPk(targetId, { transaction, lock: transaction.LOCK.UPDATE });
      if (!target) throw new AppError('Không tìm thấy tài khoản khách hàng.', 404);
      if (target.role === 'admin') {
        throw new AppError('Tài khoản này đã là quản trị viên.', 409);
      }
      if (target.status !== 'active') throw new AppError('Không thể nâng cấp tài khoản đang bị khóa.', 409);
      if (target.registrationPending) throw new AppError('Tài khoản chưa xác minh email.', 409);
      if (target.googleSubject && !promotionHash) throw new AppError('Tài khoản Google cần đặt mật khẩu mới trước khi nâng cấp.', 422);
      if (promotionHash) target.passwordHash = promotionHash;
      target.role = 'admin';
      target.adminPermissions = nextPermissions;
      // Admin accounts cannot sign in with Google; clear any linked Google subject and revoke sessions.
      target.googleSubject = null;
      await target.save({ transaction });
      await PasswordResetToken.update({ usedAt: new Date() }, {
        where: { userId: target.id, usedAt: null }, transaction,
      });
      await RefreshToken.update(
        { revokedAt: new Date() },
        { where: { userId: target.id, revokedAt: null }, transaction },
      );
      return target;
    });

    await audit(req, 'ADMIN_PROMOTED', 'User', promoted.id, {
      isSuperAdmin: nextPermissions === null,
      permissions: nextPermissions || ['*'],
    });
    return success(res, serializeAdminAccount(promoted), 'Đã nâng cấp tài khoản thành quản trị viên.', 201);
  }

  // Mode B: Create a brand-new admin account.
  const fullName = String(req.body.fullName || '').trim();
  const email = normalizeEmailAddress(req.body.email);
  const phone = req.body.phone ? normalizePhoneNumber(req.body.phone) : null;
  const password = req.body.password;
  const status = req.body.status || 'active';

  if (fullName.length < 2 || fullName.length > 120) {
    throw new AppError('Họ tên phải có từ 2 đến 120 ký tự.', 422);
  }
  if (!isValidEmailAddress(email)) {
    throw new AppError('Email không hợp lệ.', 422);
  }
  if (phone && !isValidPhoneNumber(phone)) {
    throw new AppError('Số điện thoại không hợp lệ (cần 8–15 chữ số).', 422);
  }
  if (typeof password !== 'string' || password.length < 8 || !isWithinBcryptLimit(password)) {
    throw new AppError('Mật khẩu phải từ 8 ký tự và không vượt quá 72 byte.', 422);
  }
  if (!['active', 'blocked'].includes(status)) {
    throw new AppError('Trạng thái không hợp lệ.', 422);
  }

  if (await User.findOne({ where: { email } })) {
    throw new AppError('Email này đã được sử dụng.', 409);
  }
  if (phone) await assertUniquePhone(phone);

  const passwordHash = await bcrypt.hash(password, 12);
  let created;
  try {
    created = await sequelize.transaction(async (transaction) => {
      await lockSuperActor(req, transaction);
      if (phone) await assertUniquePhone(phone, { transaction, lock: transaction.LOCK.UPDATE });
      const user = await User.create({
        fullName,
        email,
        phone,
        passwordHash,
        role: 'admin',
        status,
        adminPermissions: nextPermissions,
      }, { transaction });
      await Cart.create({ userId: user.id }, { transaction });
      return user;
    });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      throw new AppError('Email này đã được sử dụng.', 409);
    }
    throw error;
  }

  await audit(req, 'ADMIN_CREATED', 'User', created.id, {
    isSuperAdmin: nextPermissions === null,
    permissions: nextPermissions || ['*'],
  });
  return success(res, serializeAdminAccount(created), 'Đã tạo tài khoản quản trị viên.', 201);
};

export const putAdminsById = async (req, res) => {
  const targetId = Number(req.params.id);
  const isSelf = targetId === Number(req.user.id);

  if (req.body.fullName !== undefined && (typeof req.body.fullName !== 'string' || req.body.fullName.trim().length < 2 || req.body.fullName.trim().length > 120)) {
    throw new AppError('Họ tên phải có từ 2 đến 120 ký tự.', 422);
  }
  if (req.body.phone !== undefined && req.body.phone !== null && req.body.phone !== '' && (typeof req.body.phone !== 'string' || !isValidPhoneNumber(req.body.phone))) {
    throw new AppError('Số điện thoại không hợp lệ (cần 8–15 chữ số).', 422);
  }
  if (req.body.status !== undefined && !['active', 'blocked'].includes(req.body.status)) {
    throw new AppError('Trạng thái không hợp lệ.', 422);
  }
  if (req.body.password !== undefined && req.body.password !== '' && (typeof req.body.password !== 'string' || req.body.password.length < 8 || !isWithinBcryptLimit(req.body.password))) {
    throw new AppError('Mật khẩu phải từ 8 ký tự và không vượt quá 72 byte.', 422);
  }

  if (req.body.isSuperAdmin !== undefined && typeof req.body.isSuperAdmin !== 'boolean') throw new AppError('Giá trị quyền không hợp lệ.', 422);
  const updatingPerms = req.body.isSuperAdmin !== undefined || req.body.adminPermissions !== undefined;
  const nextPermissions = updatingPerms
    ? resolvePermissionPayload({
      isSuperAdmin: req.body.isSuperAdmin === true,
      adminPermissions: req.body.adminPermissions,
    })
    : undefined;

  if (isSelf) {
    if (req.body.status === 'blocked') {
      throw new AppError('Không thể tự khóa tài khoản quản trị đang đăng nhập.', 409);
    }
    if (updatingPerms && nextPermissions !== null) {
      throw new AppError('Không thể tự hạ quyền Super Admin của chính mình.', 409);
    }
  }

  if (updatingPerms || req.body.status !== undefined || req.body.password) {
    await verifyStepUpPassword(req, 'ADMIN_SECURITY_UPDATE');
  }

  const nextHash = req.body.password ? await bcrypt.hash(req.body.password, 12) : null;

  const updated = await sequelize.transaction(async (transaction) => {
    await lockSuperActor(req, transaction);
    const target = await User.findOne({
      where: { id: targetId, role: 'admin' },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!target) throw new AppError('Không tìm thấy quản trị viên.', 404);

    if (req.body.email !== undefined && normalizeEmailAddress(req.body.email) !== target.email) {
      throw new AppError('Email đăng nhập của quản trị viên đã được khóa, không thể thay đổi.', 403);
    }

    const wasActiveSuper = target.status === 'active' && isSuperAdmin(target);
    const nextStatus = req.body.status !== undefined ? req.body.status : target.status;
    const willBeSuper = updatingPerms ? nextPermissions === null : isSuperAdmin(target);
    const willBeActiveSuper = nextStatus === 'active' && willBeSuper;
    const permissionsChanged = updatingPerms && (isSuperAdmin(target) !== willBeSuper || JSON.stringify(getUserPermissions(target).sort()) !== JSON.stringify((nextPermissions || ADMIN_PERMISSION_KEYS).slice().sort()));

    if (wasActiveSuper && !willBeActiveSuper) {
      const otherSupers = await countActiveSuperAdmins(transaction, target.id);
      if (otherSupers < 1) {
        throw new AppError('Hệ thống phải còn ít nhất 1 Super Admin đang hoạt động.', 409);
      }
    }

    const before = {
      fullName: target.fullName,
      phone: target.phone,
      status: target.status,
      isSuperAdmin: isSuperAdmin(target),
      adminPermissions: target.adminPermissions || ['*'],
    };

    if (req.body.fullName !== undefined) target.fullName = req.body.fullName.trim();
    if (req.body.phone !== undefined) {
      const normalizedPhone = req.body.phone ? normalizePhoneNumber(req.body.phone) : null;
      if (normalizedPhone) {
        await assertUniquePhone(normalizedPhone, {
          excludeUserId: target.id,
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
      }
      target.phone = normalizedPhone;
    }
    if (req.body.status !== undefined) target.status = req.body.status;
    if (updatingPerms) target.adminPermissions = nextPermissions;
    if (nextHash) target.passwordHash = nextHash;

    await target.save({ transaction });
    if (nextHash || target.status === 'blocked') {
      await PasswordResetToken.update({ usedAt: new Date() }, {
        where: { userId: target.id, usedAt: null }, transaction,
      });
    }
    if (nextHash || permissionsChanged || target.status === 'blocked') {
      await RefreshToken.update(
        { revokedAt: new Date() },
        { where: { userId: target.id, revokedAt: null }, transaction },
      );
    }
    const after = {
      fullName: target.fullName,
      phone: target.phone,
      status: target.status,
      isSuperAdmin: isSuperAdmin(target),
      adminPermissions: target.adminPermissions || ['*'],
    };
    const diff = buildFieldChanges(before, after, ['fullName', 'phone', 'status', 'isSuperAdmin', 'adminPermissions']);
    if (nextHash) diff.passwordChanged = { from: false, to: true };
    target._auditChanges = diff;
    return target;
  });

  const reloginRequired = Boolean(isSelf && nextHash);
  if (reloginRequired) {
    clearRefreshCookie(res);
  }

  await audit(req, 'ADMIN_UPDATED', 'User', updated.id, {
    targetLabel: `${updated.fullName} (${updated.email})`,
    status: updated.status,
    isSuperAdmin: isSuperAdmin(updated),
    permissions: updated.adminPermissions || ['*'],
    changes: updated._auditChanges || {},
  });
  return success(
    res,
    { ...serializeAdminAccount(updated), reloginRequired },
    reloginRequired
      ? 'Đã đổi mật khẩu quản trị. Vui lòng đăng nhập lại.'
      : 'Đã cập nhật phân quyền quản trị viên.',
  );
};

export const deleteAdminsById = async (req, res) => {
  const targetId = Number(req.params.id);
  if (targetId === Number(req.user.id)) {
    throw new AppError('Không thể tự thu hồi quyền quản trị của chính mình.', 409);
  }
  await verifyStepUpPassword(req, 'ADMIN_REVOKE');

  const demoted = await sequelize.transaction(async (transaction) => {
    await lockSuperActor(req, transaction);
    const target = await User.findOne({
      where: { id: targetId, role: 'admin' },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!target) throw new AppError('Không tìm thấy quản trị viên.', 404);

    if (target.status === 'active' && isSuperAdmin(target)) {
      const otherSupers = await countActiveSuperAdmins(transaction, target.id);
      if (otherSupers < 1) {
        throw new AppError('Hệ thống phải còn ít nhất 1 Super Admin đang hoạt động.', 409);
      }
    }

    await Setting.destroy({ where: { key: { [Op.in]: ['admin_totp_'+target.id, 'admin_totp_pending_'+target.id] } }, transaction });
    target.role = 'customer';
    target.adminPermissions = null;
    await target.save({ transaction });
    await RefreshToken.update(
      { revokedAt: new Date() },
      { where: { userId: target.id, revokedAt: null }, transaction },
    );
    return target;
  });

  await audit(req, 'ADMIN_REVOKED', 'User', demoted.id, {
    targetLabel: `${demoted.fullName} (${demoted.email})`,
    email: demoted.email,
    changes: { role: { from: 'admin', to: 'customer' } },
  });
  return success(res, { id: demoted.id, role: 'customer' }, 'Đã thu hồi quyền quản trị (chuyển về tài khoản khách hàng).');
};

export const getAllAdminSessions = async (req, res) => {
  const admins = await User.findAll({
    where: { role: 'admin' },
    attributes: ['id', 'fullName', 'email', 'role', 'status', 'adminPermissions'],
    order: [['id', 'ASC']],
  });
  const adminIds = admins.filter(item => item.status === "active").map(item => item.id);
  const activeTokens = adminIds.length
    ? await RefreshToken.findAll({
      where: {
        userId: { [Op.in]: adminIds },
        revokedAt: null,
        expiresAt: { [Op.gt]: new Date() },
      },
      attributes: ['id', 'userId', 'createdAt', 'updatedAt', 'expiresAt'],
      order: [['updatedAt', 'DESC']],
    })
    : [];

  const tokensByUser = new Map();
  for (const token of activeTokens) {
    const plain = token.get ? token.get({ plain: true }) : token;
    const list = tokensByUser.get(plain.userId) || [];
    list.push({
      id: plain.id,
      createdAt: plain.createdAt,
      updatedAt: plain.updatedAt,
      expiresAt: plain.expiresAt,
      current: Number(plain.id) === Number(req.authSessionId),
    });
    tokensByUser.set(plain.userId, list);
  }

  const rows = admins.map((admin) => {
    const plain = admin.get ? admin.get({ plain: true }) : admin;
    const sessions = tokensByUser.get(plain.id) || [];
    const superFlag = isSuperAdmin(plain);
    return {
      userId: plain.id,
      fullName: plain.fullName,
      email: plain.email,
      status: plain.status,
      isSuperAdmin: superFlag,
      isSelf: Number(plain.id) === Number(req.user.id),
      activeSessionCount: sessions.length,
      lastActiveAt: sessions[0]?.updatedAt || null,
      latestExpiryAt: sessions.reduce((max, s) => (!max || new Date(s.expiresAt) > new Date(max) ? s.expiresAt : max), null),
      sessions,
    };
  });

  const subAdminSessions = rows
    .filter((item) => !item.isSuperAdmin)
    .reduce((sum, item) => sum + item.activeSessionCount, 0);

  return success(res, rows, 'Đã tải danh sách phiên quản trị.', 200, {
    summary: {
      totalActiveSessions: activeTokens.length,
      subAdminSessions,
      activeSubAdmins: rows.filter((item) => !item.isSuperAdmin && item.activeSessionCount > 0).length,
    },
  });
};

export const revokeSingleAdminSessions = async (req, res) => {
  const targetId = Number(req.params.id);
  if (targetId === Number(req.user.id)) {
    throw new AppError('Hãy dùng mục Bảo mật để thu hồi phiên khác của chính bạn.', 409);
  }

  await verifyStepUpPassword(req, 'ADMIN_REVOKE_SESSIONS');
  const { target, revokedCount } = await sequelize.transaction(async transaction => {
    await lockSuperActor(req, transaction);
    const target = await User.findOne({ where: { id: targetId, role: 'admin' }, transaction, lock: transaction.LOCK.UPDATE });
    if (!target) throw new AppError('Không tìm thấy quản trị viên.', 404);
    const [revokedCount] = await RefreshToken.update(
      { revokedAt: new Date() }, { where: { userId: target.id, revokedAt: null }, transaction },
    );
    return { target, revokedCount };
  });
  await audit(req, 'ADMIN_SESSIONS_KICKED', 'User', target.id, {
    email: target.email,
    revokedCount,
  });
  return success(res, { userId: target.id, revokedCount }, `Đã đăng xuất khẩn cấp ${target.fullName} (${revokedCount} phiên).`);
};

export const revokeAllSubAdminSessions = async (req, res) => {
  await verifyStepUpPassword(req, 'ADMIN_REVOKE_ALL_SUB_SESSIONS');

  const { ids, revokedCount } = await sequelize.transaction(async transaction => {
    await lockSuperActor(req, transaction);
    const subAdmins = await User.findAll({
      where: { role: 'admin', id: { [Op.ne]: req.user.id }, adminPermissions: { [Op.not]: null } },
      attributes: ['id', 'role', 'adminPermissions'],
      transaction, lock: transaction.LOCK.UPDATE, order: [['id', 'ASC']],
    });
    const ids = subAdmins.filter(item => item.role === 'admin' && !isSuperAdmin(item) && Number(item.id) !== Number(req.user.id)).map(item => item.id);
    const [revokedCount] = ids.length ? await RefreshToken.update(
      { revokedAt: new Date() }, { where: { userId: { [Op.in]: ids }, revokedAt: null }, transaction },
    ) : [0];
    return { ids, revokedCount };
  });

  await audit(req, 'ADMIN_SUBADMIN_SESSIONS_REVOKED_ALL', 'User', req.user.id, {
    affectedAdmins: ids.length,
    revokedCount,
  });
  return success(
    res,
    { affectedAdmins: ids.length, revokedCount },
    revokedCount > 0
      ? `Đã đăng xuất khẩn cấp toàn bộ Admin phụ (${revokedCount} phiên).`
      : 'Không có phiên Admin phụ nào đang hoạt động.',
  );
};

export const getEmergencyControls = async (_req, res) => {
  const controls = await getSystemControls({ fresh: true });
  return success(res, controls, 'Đã tải trạng thái công tắc khẩn cấp.');
};

export const putEmergencyControls = async (req, res) => {
  await verifyStepUpPassword(req, 'ADMIN_EMERGENCY_CONTROLS');

  const { maintenanceMode, maintenanceMessage, registrationLocked, ordersEnabled, maintenanceScheduleStart, maintenanceScheduleEnd } = req.body || {};
  if (maintenanceMode !== undefined && typeof maintenanceMode !== 'boolean') {
    throw new AppError('Giá trị chế độ bảo trì không hợp lệ.', 422);
  }
  if (registrationLocked !== undefined && typeof registrationLocked !== 'boolean') {
    throw new AppError('Giá trị khóa đăng ký không hợp lệ.', 422);
  }
  if (ordersEnabled !== undefined && typeof ordersEnabled !== 'boolean') {
    throw new AppError('Giá trị nhận đơn không hợp lệ.', 422);
  }
  if (maintenanceMessage !== undefined && (typeof maintenanceMessage !== 'string' || maintenanceMessage.length > 600)) {
    throw new AppError('Thông báo bảo trì tối đa 600 ký tự.', 422);
  }

  const scheduleStart = maintenanceScheduleStart === undefined ? undefined : String(maintenanceScheduleStart || '').trim();
  const scheduleEnd = maintenanceScheduleEnd === undefined ? undefined : String(maintenanceScheduleEnd || '').trim();
  const before = await getSystemControls({ fresh: true });
  if (scheduleStart !== undefined || scheduleEnd !== undefined) {
    const nextStart = scheduleStart ?? before.maintenanceScheduleStart;
    const nextEnd = scheduleEnd ?? before.maintenanceScheduleEnd;
    if (Boolean(nextStart) !== Boolean(nextEnd)) {
      throw new AppError('Lịch bảo trì cần có cả thời điểm bắt đầu và kết thúc.', 422);
    }
    if (nextStart && !isValidVietnamDateTime(nextStart)) {
      throw new AppError('Thời điểm bắt đầu bảo trì không hợp lệ.', 422);
    }
    if (nextEnd && !isValidVietnamDateTime(nextEnd)) {
      throw new AppError('Thời điểm kết thúc bảo trì không hợp lệ.', 422);
    }
    if (nextStart && Date.parse(`${nextStart}:00+07:00`) >= Date.parse(`${nextEnd}:00+07:00`)) {
      throw new AppError('Thời điểm kết thúc phải sau thời điểm bắt đầu.', 422);
    }
  }

  await sequelize.transaction(async (transaction) => {
    await lockSuperActor(req, transaction);
    await saveSystemControls({ maintenanceMode, maintenanceMessage, registrationLocked, ordersEnabled, maintenanceScheduleStart: scheduleStart, maintenanceScheduleEnd: scheduleEnd }, transaction);
  });

  invalidateSystemControlsCache();
  const next = await getSystemControls({ fresh: true });
  const changes = buildFieldChanges(before, next, ['maintenanceMode', 'maintenanceActive', 'registrationLocked', 'ordersEnabled', 'maintenanceMessage', 'maintenanceScheduleStart', 'maintenanceScheduleEnd']);
  await audit(req, 'ADMIN_EMERGENCY_UPDATED', 'Setting', null, {
    targetLabel: 'Công tắc khẩn cấp',
    maintenanceMode: next.maintenanceMode,
    maintenanceActive: next.maintenanceActive,
    registrationLocked: next.registrationLocked,
    ordersEnabled: next.ordersEnabled,
    changes,
  });
  return success(res, next, 'Đã cập nhật công tắc khẩn cấp hệ thống.');
};
