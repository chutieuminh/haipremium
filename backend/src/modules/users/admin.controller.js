import bcrypt from 'bcryptjs';

import { Op } from 'sequelize';
import { sequelize } from "../../config.js";
import { Cart, RefreshToken, User } from "../../models.js";

import { AppError, success } from '../../common/http.js';
import { audit } from '../../common/audit.js';
import { escapeLike, isValidEmailAddress, isValidPhoneNumber, normalizeEmailAddress, normalizePhoneNumber } from '../../services/validation.js';

import { optionalPage, pageMeta } from "../admin-shared.js";

export const getUsers = async (req, res) => {
  const where = { role: 'customer' };
  if(['active','blocked'].includes(req.query.status)) where.status=req.query.status;
  if (req.query.q) {
    const q = `%${escapeLike(req.query.q)}%`;
    where[Op.or] = [{ fullName: { [Op.like]: q } }, { email: { [Op.like]: q } }, { phone: { [Op.like]: q } }];
  }
  const page = optionalPage(req.query);
  const sorts={oldest:[['createdAt','ASC']],name:[['fullName','ASC']],id:[['id','ASC']],newest:[['createdAt','DESC']]};
  const options = { where, attributes: { exclude: ['passwordHash'] }, order: [...(Object.hasOwn(sorts,req.query.sort)?sorts[req.query.sort]:sorts.newest),['id','DESC']] };
  if (!page) return success(res, await User.findAll(options));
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
  return success(res, rows, 'Đã tải khách hàng.', 200, meta);
};

export const postUsers = async (req, res) => {
  const email = normalizeEmailAddress(req.body.email);
  const fullName = String(req.body.fullName || '').trim();
  const phone = req.body.phone ? normalizePhoneNumber(req.body.phone) : null;
  if (await User.findOne({ where: { email } })) throw new AppError('Email này đã tồn tại.', 409);
  if (typeof req.body.password !== 'string' || Buffer.byteLength(req.body.password) > 72) throw new AppError('Mật khẩu không hợp lệ.', 422);
  if (req.body.status !== undefined && !['active','blocked'].includes(req.body.status)) throw new AppError('Trạng thái không hợp lệ.', 422);
  const passwordHash = await bcrypt.hash(req.body.password, 12);
  let user;
  try {
    user = await sequelize.transaction(async transaction => {
      const created = await User.create({ fullName, email, phone, passwordHash, role: 'customer', status: req.body.status || 'active' }, { transaction });
      await Cart.create({ userId: created.id }, { transaction });
      return created;
    });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') throw new AppError('Email này đã tồn tại.', 409);
    throw error;
  }
  await audit(req, 'USER_CREATED_BY_ADMIN', 'User', user.id);
  const safe = user.get({ plain: true });
  delete safe.passwordHash;
  return success(res, safe, 'Đã tạo khách hàng.', 201);
};

export const putUsersById = async (req, res) => {
  if (req.body.status !== undefined && !['active','blocked'].includes(req.body.status)) throw new AppError('Trạng thái không hợp lệ.', 422);
  if (req.body.fullName !== undefined && (typeof req.body.fullName !== 'string' || req.body.fullName.trim().length < 2 || req.body.fullName.trim().length > 120)) throw new AppError('Họ tên không hợp lệ.', 422);
  if (req.body.email !== undefined && (typeof req.body.email !== 'string' || !isValidEmailAddress(req.body.email))) throw new AppError('Email không hợp lệ.', 422);
  if (req.body.phone !== undefined && req.body.phone !== null && req.body.phone !== '' && (typeof req.body.phone !== 'string' || !isValidPhoneNumber(req.body.phone))) throw new AppError('Số điện thoại không hợp lệ.', 422);
  if (req.body.password !== undefined && req.body.password !== '' && (typeof req.body.password !== 'string' || req.body.password.length < 8 || Buffer.byteLength(req.body.password) > 72)) throw new AppError('Mật khẩu không hợp lệ.', 422);
  if (req.body.internalNote !== undefined && (typeof req.body.internalNote !== 'string' || req.body.internalNote.length > 5000)) throw new AppError('Ghi chú không hợp lệ.', 422);
  const hash = req.body.password ? await bcrypt.hash(req.body.password, 12) : null;
  let updated;
  try {
    updated = await sequelize.transaction(async transaction => {
      const locked = await User.findOne({ where: { id: req.params.id, role: 'customer' }, transaction, lock: transaction.LOCK.UPDATE });
      if (!locked) throw new AppError('Không tìm thấy khách hàng.', 404);
      const emailChanged = req.body.email !== undefined && normalizeEmailAddress(req.body.email) !== locked.email;
      if (req.body.internalNote !== undefined) locked.internalNote = req.body.internalNote;
      if (req.body.fullName !== undefined) locked.fullName = req.body.fullName.trim();
      if (req.body.email !== undefined) locked.email = normalizeEmailAddress(req.body.email);
      if (req.body.phone !== undefined) locked.phone = req.body.phone ? normalizePhoneNumber(req.body.phone) : null;
      if (req.body.status !== undefined) locked.status = req.body.status;
      if (hash) locked.passwordHash = hash;
      await locked.save({ transaction });
      if (hash || emailChanged || locked.status === 'blocked') {
        await RefreshToken.update({ revokedAt: new Date() }, { where: { userId: locked.id, revokedAt: null }, transaction });
      }
      return locked;
    });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') throw new AppError('Email này đã được sử dụng.', 409);
    throw error;
  }
  await audit(req, 'USER_UPDATED_BY_ADMIN', 'User', updated.id);
  const safe = updated.get({ plain: true });
  delete safe.passwordHash;
  return success(res, safe, 'Đã cập nhật khách hàng.');
};

export const putUsersByIdStatus = async (req, res) => {
  const user = await sequelize.transaction(async transaction => {
    const locked = await User.findOne({ where: { id: req.params.id, role: 'customer' }, transaction, lock: transaction.LOCK.UPDATE });
    if (!locked) throw new AppError('Không tìm thấy khách hàng.', 404);
    locked.status = req.body.status;
    await locked.save({ transaction });
    if (locked.status === 'blocked') await RefreshToken.update({ revokedAt: new Date() }, { where: { userId: locked.id, revokedAt: null }, transaction });
    return locked;
  });
  await audit(req, 'USER_STATUS_CHANGED', 'User', user.id, { status: user.status });
  return success(res, { id: user.id, status: user.status }, 'Đã cập nhật trạng thái khách hàng.');
};

export const deleteUsersById = async (req, res) => {
  const user = await sequelize.transaction(async transaction => {
    const current = await User.findOne({ where: { id: req.params.id, role: 'customer' }, transaction, lock: transaction.LOCK.UPDATE });
    if (!current) throw new AppError('Không tìm thấy khách hàng.', 404);
    current.status = 'blocked';
    await current.save({ transaction });
    await RefreshToken.update({ revokedAt: new Date() }, { where: { userId: current.id, revokedAt: null }, transaction });
    return current;
  });
  await audit(req, 'USER_BLOCKED', 'User', user.id);
  return success(res, { id: user.id, status: user.status }, 'Đã khóa khách hàng, giữ dữ liệu.');
};
