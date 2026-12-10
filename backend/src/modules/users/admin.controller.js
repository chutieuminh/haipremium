import bcrypt from 'bcryptjs';

import { Op } from 'sequelize';
import { sequelize } from "../../config.js";
import { Cart, RefreshToken, User } from "../../models.js";

import { AppError, success } from '../../common/http.js';
import { audit } from '../../common/audit.js';

import { optionalPage, pageMeta } from "../admin-shared.js";

export const getUsers = async (req, res) => {
  const where = { role: 'customer' };
  if (req.query.q) where[Op.or] = [{ fullName: { [Op.like]: `%${req.query.q}%` } }, { email: { [Op.like]: `%${req.query.q}%` } }];
  const page = optionalPage(req.query);
  const options = { where, attributes: { exclude: ['passwordHash'] }, order: [['createdAt','DESC'],['id','DESC']] };
  if (!page) return success(res, await User.findAll(options));
  const { rows, count } = await User.findAndCountAll({ ...options, limit: page.limit, offset: page.offset });
  return success(res, rows, 'Đã tải khách hàng.', 200, pageMeta(page,count));
};

export const postUsers = async (req, res) => {
  if (await User.findOne({ where: { email: req.body.email } })) throw new AppError('Email này đã tồn tại.', 409);
  if (typeof req.body.password !== 'string' || Buffer.byteLength(req.body.password) > 72) throw new AppError('Mật khẩu không hợp lệ.', 422);
  if (req.body.status !== undefined && !['active','blocked'].includes(req.body.status)) throw new AppError('Trạng thái không hợp lệ.', 422);
  const passwordHash = await bcrypt.hash(req.body.password, 12);
  const user = await sequelize.transaction(async transaction => {
    const created = await User.create({ fullName: req.body.fullName, email: req.body.email, phone: req.body.phone || null, passwordHash, role: 'customer', status: req.body.status || 'active' }, { transaction });
    await Cart.create({ userId: created.id }, { transaction });
    return created;
  });
  await audit(req, 'USER_CREATED_BY_ADMIN', 'User', user.id);
  const safe = user.get({ plain: true });
  delete safe.passwordHash;
  return success(res, safe, 'Đã tạo khách hàng.', 201);
};

export const putUsersById = async (req, res) => {
  const user = await User.findOne({ where: { id: req.params.id, role: 'customer' } });
  if (!user) throw new AppError('Không tìm thấy khách hàng.', 404);
  if (req.body.status !== undefined && !['active','blocked'].includes(req.body.status)) throw new AppError('Trạng thái không hợp lệ.', 422);
  if (req.body.fullName !== undefined && (typeof req.body.fullName !== 'string' || req.body.fullName.trim().length < 2 || req.body.fullName.length > 120)) throw new AppError('Họ tên không hợp lệ.', 422);
  if (req.body.email !== undefined && typeof req.body.email !== 'string') throw new AppError('Email không hợp lệ.', 422);
  if (req.body.password && (typeof req.body.password !== 'string' || req.body.password.length < 8 || Buffer.byteLength(req.body.password) > 72)) throw new AppError('Mật khẩu không hợp lệ.', 422);
  const hash = req.body.password ? await bcrypt.hash(req.body.password, 12) : null;
  await sequelize.transaction(async transaction => {
    const locked = await User.findByPk(user.id, { transaction, lock: transaction.LOCK.UPDATE });
    for (const key of ['fullName','email','phone','status']) if (req.body[key] !== undefined) locked[key] = req.body[key];
    if (hash) locked.passwordHash = hash;
    await locked.save({ transaction });
    if (hash || locked.status === 'blocked') await RefreshToken.update({ revokedAt: new Date() }, { where: { userId: locked.id, revokedAt: null }, transaction });
  });
  await user.reload();
  await audit(req, 'USER_UPDATED_BY_ADMIN', 'User', user.id);
  const safe = user.get({ plain: true });
  delete safe.passwordHash;
  return success(res, safe, 'Đã cập nhật khách hàng.');
};

export const putUsersByIdStatus = async (req, res) => {
  const user = await User.findOne({ where: { id: req.params.id, role: 'customer' } });
  if (!user) throw new AppError('Không tìm thấy khách hàng.', 404);
  await sequelize.transaction(async transaction => {
    const locked = await User.findByPk(user.id, { transaction, lock: transaction.LOCK.UPDATE });
    locked.status = req.body.status;
    await locked.save({ transaction });
    if (locked.status === 'blocked') await RefreshToken.update({ revokedAt: new Date() }, { where: { userId: user.id, revokedAt: null }, transaction });
  });
  await user.reload();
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
