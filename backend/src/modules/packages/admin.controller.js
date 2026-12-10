import { Op } from 'sequelize';
import { sequelize } from "../../config.js";
import { Product, ProductPackage } from "../../models.js";

import { AppError, audit, success } from "../../utils.js";

import { validatePackage, pick } from "../../services/validation.js";
import { optionalPage, pageMeta, formatAdminPackage, normalizePackageComponents } from "../admin-shared.js";

export const getPackages = async (req, res) => {
  const where = {};
  if (req.query.productId) where.productId = req.query.productId;
  if (req.query.q) { const q = '%' + String(req.query.q) + '%'; where[Op.or] = [{name:{[Op.like]:q}},{duration:{[Op.like]:q}},{accountType:{[Op.like]:q}},{'$product.name$':{[Op.like]:q}}]; }
  const options = { where, include: [{model:Product,as:'product',attributes:['id','name','slug','logo'],paranoid:false}], order:[['createdAt','DESC'],['id','DESC']] };
  const page = optionalPage(req.query);
  if (!page) return success(res,(await ProductPackage.findAll(options)).map(formatAdminPackage));
  const {rows,count}=await ProductPackage.findAndCountAll({...options,limit:page.limit,offset:page.offset,distinct:true});
  return success(res,rows.map(formatAdminPackage),'Đã tải gói sản phẩm.',200,pageMeta(page,count));
};

export const postPackages = async (req, res) => {
  const allowed = ['productId','name','duration','accountType','description','originalPrice','salePrice','warrantyDays','isActive'];
  const data = pick(req.body, allowed);
  validatePackage(data);
  // Revalidate the component list inside the write transaction before storing it.
  if (!await Product.findByPk(data.productId)) throw new AppError('Sản phẩm không tồn tại.', 422);
  const pkg = await sequelize.transaction(async transaction => {
    data.components = await normalizePackageComponents(req.body.components, data.productId, transaction);
    data.stock = 0;
    return ProductPackage.create(data, { transaction });
  });
  await audit(req, 'PACKAGE_CREATED', 'ProductPackage', pkg.id);
  return success(res, formatAdminPackage(pkg), 'Đã thêm gói sản phẩm.', 201);
};

export const putPackagesById = async (req, res) => {
  const pkg = await ProductPackage.findByPk(req.params.id);
  if (!pkg) throw new AppError('Không tìm thấy gói sản phẩm.', 404);
  const allowed = ['productId', 'name', 'duration', 'accountType', 'description', 'originalPrice', 'salePrice', 'warrantyDays', 'isActive'];
  const data = { ...pkg.get({ plain: true }), ...pick(req.body, allowed) };
  validatePackage(data);
  if (!ProductPackage.rawAttributes.accountType.values.includes(data.accountType)) throw new AppError('Loại tài khoản không hợp lệ.', 422);
  if (String(data.productId) !== String(pkg.productId)) throw new AppError('Không thể chuyển gói sang sản phẩm khác.', 422);
  const updated = await sequelize.transaction(async transaction => {
    const locked = await ProductPackage.findByPk(pkg.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!locked) throw new AppError('Gói không tồn tại.', 404);
    for (const key of allowed) if (req.body[key] !== undefined) locked[key] = req.body[key];
    if (req.body.components !== undefined) locked.components = await normalizePackageComponents(req.body.components, locked.productId, transaction);
    locked.stock = 0;
    validatePackage(locked.get({ plain: true }));
    await locked.save({ transaction });
    return locked;
  });
  await audit(req, 'PACKAGE_UPDATED', 'ProductPackage', pkg.id);
  return success(res, formatAdminPackage(updated), 'Đã cập nhật gói sản phẩm.');
};

export const deletePackagesById = async (req, res) => {
  const pkg = await sequelize.transaction(async transaction => {
    const locked = await ProductPackage.findByPk(req.params.id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!locked) throw new AppError('Không tìm thấy gói sản phẩm.', 404);
    locked.isActive = false;
    await locked.save({ transaction });
    return locked;
  });
  await audit(req, 'PACKAGE_DISABLED', 'ProductPackage', pkg.id);
  return success(res, formatAdminPackage(pkg), 'Đã ẩn gói sản phẩm, giữ dữ liệu lịch sử.');
};
