import bcrypt from 'bcryptjs';

import { Op } from 'sequelize';
import { sequelize } from "../../config.js";
import { Cart, CouponUsage, Order, OrderDelivery, PasswordResetToken, RefreshToken, User } from "../../models.js";

import { hasAdminPermission } from '../../common/permissions.js';
import { AppError, success } from '../../common/http.js';
import { audit, buildFieldChanges, pickAuditSnapshot, toPlainAuditRecord } from '../../common/audit.js';
import { escapeLike, isValidEmailAddress, isValidPhoneNumber, normalizeEmailAddress, normalizePhoneNumber } from '../../services/validation.js';
import { assertUniquePhone } from '../auth/phone.service.js';

import { optionalPage, pageMeta } from "../admin-shared.js";

const serializeAdminUser = (record) => {
  const plain = record.get ? record.get({ plain: true }) : { ...record };
  const googleLinked = Boolean(plain.googleSubject);
  delete plain.passwordHash;
  delete plain.googleSubject;
  return { ...plain, googleLinked };
};

export const getUsers = async (req, res) => {
  const serialize = record => { const user = serializeAdminUser(record); if (!hasAdminPermission(req.user, "users")) delete user.internalNote; return user; };
  const where = { role: 'customer' };
  if(['active','blocked'].includes(req.query.status)) where.status=req.query.status;
  if (req.query.q) {
    const q = `%${escapeLike(req.query.q)}%`;
    where[Op.or] = [{ fullName: { [Op.like]: q } }, { email: { [Op.like]: q } }, { phone: { [Op.like]: q } }];
  }
  const page = optionalPage(req.query);
  const sorts={oldest:[['createdAt','ASC']],name:[['fullName','ASC']],id:[['id','ASC']],newest:[['createdAt','DESC']]};
  const options = { where, attributes: { exclude: ['passwordHash'] }, order: [...(Object.hasOwn(sorts,req.query.sort)?sorts[req.query.sort]:sorts.newest),['id','DESC']] };
  if (!page) return success(res, (await User.findAll(options)).map(serialize));
  const { rows, count } = await User.findAndCountAll({ ...options, limit: page.limit, offset: page.offset });
  const meta=pageMeta(page,count);
  if(req.query.summary==='true'){
    const base={role:'customer'};
    const [total,active,blocked,withPhone,recent]=await Promise.all([
      User.count({where:base}),User.count({where:{...base,status:'active'}}),User.count({where:{...base,status:'blocked'}}),
      User.count({where:{...base,phone:{[Op.not]:null,[Op.ne]:''}}}),
      User.count({where:{...base,createdAt:{[Op.gte]:new Date(Date.now()-7*86400000)}}})
    ]);
    meta.summary={total,active,blocked,withPhone,recent};
  }
  return success(res, rows.map(serialize), 'Đã tải khách hàng.', 200, meta);
};

export const postUsers = async (req, res) => {
  const email = normalizeEmailAddress(req.body.email);
  const fullName = String(req.body.fullName || '').trim();
  const phone = req.body.phone ? normalizePhoneNumber(req.body.phone) : null;
  if (await User.findOne({ where: { email } })) throw new AppError('Email này đã tồn tại.', 409);
  if (phone) await assertUniquePhone(phone);
  if (typeof req.body.password !== 'string' || Buffer.byteLength(req.body.password) > 72) throw new AppError('Mật khẩu không hợp lệ.', 422);
  if (req.body.status !== undefined && !['active','blocked'].includes(req.body.status)) throw new AppError('Trạng thái không hợp lệ.', 422);
  const passwordHash = await bcrypt.hash(req.body.password, 12);
  let user;
  try {
    user = await sequelize.transaction(async transaction => {
      if (phone) await assertUniquePhone(phone, { transaction, lock: transaction.LOCK.UPDATE });
      const created = await User.create({ fullName, email, phone, passwordHash, role: 'customer', status: req.body.status || 'active' }, { transaction });
      await Cart.create({ userId: created.id }, { transaction });
      return created;
    });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') throw new AppError('Email này đã tồn tại.', 409);
    throw error;
  }
  await audit(req, 'USER_CREATED_BY_ADMIN', 'User', user.id, {
    targetLabel: `${user.fullName} (${user.email})`,
    snapshot: pickAuditSnapshot(user, ['fullName', 'email', 'phone', 'status']),
  });
  return success(res, serializeAdminUser(user), 'Đã tạo khách hàng.', 201);
};

export const putUsersById = async (req, res) => {
  if (req.body.status !== undefined && !['active','blocked'].includes(req.body.status)) throw new AppError('Trạng thái không hợp lệ.', 422);
  if (req.body.fullName !== undefined && (typeof req.body.fullName !== 'string' || req.body.fullName.trim().length < 2 || req.body.fullName.trim().length > 120)) throw new AppError('Họ tên không hợp lệ.', 422);
  if (req.body.email !== undefined && (typeof req.body.email !== 'string' || !isValidEmailAddress(req.body.email))) throw new AppError('Email không hợp lệ.', 422);
  if (req.body.phone !== undefined && req.body.phone !== null && req.body.phone !== '' && (typeof req.body.phone !== 'string' || !isValidPhoneNumber(req.body.phone))) throw new AppError('Số điện thoại không hợp lệ.', 422);
  if (req.body.password !== undefined && req.body.password !== '' && (typeof req.body.password !== 'string' || req.body.password.length < 8 || Buffer.byteLength(req.body.password) > 72)) throw new AppError('Mật khẩu không hợp lệ.', 422);
  if (req.body.internalNote !== undefined && (typeof req.body.internalNote !== 'string' || req.body.internalNote.length > 5000)) throw new AppError('Ghi chú không hợp lệ.', 422);
  const hash = req.body.password ? await bcrypt.hash(req.body.password, 12) : null;
  let updated, changes;
  try {
    ({ updated, changes } = await sequelize.transaction(async transaction => {
      const locked = await User.findOne({ where: { id: req.params.id, role: 'customer' }, transaction, lock: transaction.LOCK.UPDATE });
      if (!locked) throw new AppError('Không tìm thấy khách hàng.', 404);
      const before = toPlainAuditRecord(locked);
      const emailChanged = req.body.email !== undefined && normalizeEmailAddress(req.body.email) !== locked.email;
      const hadGoogle = Boolean(locked.googleSubject);
      if (req.body.internalNote !== undefined) locked.internalNote = req.body.internalNote;
      if (req.body.fullName !== undefined) locked.fullName = req.body.fullName.trim();
      if (req.body.email !== undefined) {
        locked.email = normalizeEmailAddress(req.body.email);
        // Unlink old Google identity when email changes so the previous Google account cannot sign into the new email.
        if (emailChanged) locked.googleSubject = null;
      }
      if (req.body.phone !== undefined) {
        const nextPhone = req.body.phone ? normalizePhoneNumber(req.body.phone) : null;
        if (nextPhone) {
          await assertUniquePhone(nextPhone, {
            excludeUserId: locked.id,
            transaction,
            lock: transaction.LOCK.UPDATE,
          });
        }
        locked.phone = nextPhone;
      }
      if (req.body.status !== undefined) locked.status = req.body.status;
      if (hash) locked.passwordHash = hash;
      await locked.save({ transaction });
      if (hash || emailChanged || locked.status === 'blocked') {
        const now = new Date();
        await PasswordResetToken.update({ usedAt: now }, { where: { userId: locked.id, usedAt: null }, transaction });
        await RefreshToken.update({ revokedAt: now }, { where: { userId: locked.id, revokedAt: null }, transaction });
      }
      const diff = buildFieldChanges(before, locked, ['fullName', 'email', 'phone', 'status', 'internalNote']);
      if (hash) diff.passwordChanged = { from: false, to: true };
      if (emailChanged && hadGoogle) diff.googleLinked = { from: true, to: false };
      return { updated: locked, changes: diff };
    }));
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') throw new AppError('Email này đã được sử dụng.', 409);
    throw error;
  }
  await audit(req, 'USER_UPDATED_BY_ADMIN', 'User', updated.id, {
    targetLabel: `${updated.fullName} (${updated.email})`,
    changes,
  });
  return success(res, serializeAdminUser(updated), 'Đã cập nhật khách hàng.');
};

export const putUsersByIdStatus = async (req, res) => {
  const { user, prevStatus } = await sequelize.transaction(async transaction => {
    const locked = await User.findOne({ where: { id: req.params.id, role: 'customer' }, transaction, lock: transaction.LOCK.UPDATE });
    if (!locked) throw new AppError('Không tìm thấy khách hàng.', 404);
    const prev = locked.status;
    locked.status = req.body.status;
    await locked.save({ transaction });
    if (locked.status === 'blocked') {
      const now = new Date();
      await PasswordResetToken.update({ usedAt: now }, { where: { userId: locked.id, usedAt: null }, transaction });
      await RefreshToken.update({ revokedAt: now }, { where: { userId: locked.id, revokedAt: null }, transaction });
    }
    return { user: locked, prevStatus: prev };
  });
  await audit(req, 'USER_STATUS_CHANGED', 'User', user.id, {
    targetLabel: `${user.fullName} (${user.email})`,
    status: user.status,
    changes: { status: { from: prevStatus, to: user.status } },
  });
  return success(res, { id: user.id, status: user.status }, 'Đã cập nhật trạng thái khách hàng.');
};

export const deleteUsersById = async (req, res) => {
  let deletedSnapshot;
  try {
    deletedSnapshot = await sequelize.transaction(async (transaction) => {
      const current = await User.findOne({
        where: { id: req.params.id, role: 'customer' },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!current) throw new AppError('Không tìm thấy khách hàng.', 404);

      const [orderCount, couponUsageCount, deliveryCount] = await Promise.all([
        Order.count({ where: { userId: current.id }, transaction }),
        CouponUsage.count({ where: { userId: current.id }, transaction }),
        OrderDelivery.count({ where: { userId: current.id }, transaction }),
      ]);
      if (orderCount + couponUsageCount + deliveryCount > 0) {
        throw new AppError(
          'Không thể xóa vĩnh viễn tài khoản đã có đơn hàng hoặc lịch sử giao dịch. Hãy dùng chức năng Khóa tài khoản để giữ dữ liệu.',
          409,
        );
      }

      const snapshot = { id: current.id, email: current.email, fullName: current.fullName };
      await RefreshToken.destroy({ where: { userId: current.id }, transaction });
      await Cart.destroy({ where: { userId: current.id }, transaction });
      await current.destroy({ transaction });
      return snapshot;
    });
  } catch (error) {
    if (error.name === 'SequelizeForeignKeyConstraintError' || error.original?.code === 'ER_ROW_IS_REFERENCED_2') {
      throw new AppError(
        'Không thể xóa vĩnh viễn tài khoản đang gắn với dữ liệu lịch sử hệ thống. Hãy dùng chức năng Khóa tài khoản.',
        409,
      );
    }
    throw error;
  }

  await audit(req, 'USER_DELETED', 'User', deletedSnapshot.id, {
    targetLabel: `${deletedSnapshot.fullName} (${deletedSnapshot.email})`,
    email: deletedSnapshot.email,
    fullName: deletedSnapshot.fullName,
    snapshot: deletedSnapshot,
  });
  return success(res, { id: deletedSnapshot.id, deleted: true }, 'Đã xóa tài khoản khách hàng.');
};
