import { Op } from 'sequelize';
import { sequelize } from "../../config.js";
import { Product, ProductPackage } from "../../models.js";

import { AppError, success } from '../../common/http.js';
import { audit } from '../../common/audit.js';

import { validatePackage, pick } from "../../services/validation.js";
import { optionalPage, pageMeta, formatAdminPackage, normalizePackageComponents } from "../admin-shared.js";

function normalizeWarranty(data) {
  if(data.warrantyMode==='none') data.warrantyDays=0;
  if(data.warrantyMode==='full') {
    const match=String(data.duration||'').trim().toLowerCase().match(/^(\d+)\s*(ngày|ngay|tháng|thang|năm|nam)$/);
    if(match) data.warrantyDays=Number(match[1]) * (['năm','nam'].includes(match[2])?365:['tháng','thang'].includes(match[2])?30:1);
  }
}

export const getPackages = async (req, res) => {
  const where = {};
  if (req.query.productId) where.productId = req.query.productId;
  if (req.query.q) { const q = '%' + String(req.query.q) + '%'; where[Op.or] = [{name:{[Op.like]:q}},{duration:{[Op.like]:q}},{accountType:{[Op.like]:q}},{'$product.name$':{[Op.like]:q}}]; }
  const options = { where, include: [{model:Product,as:'product',attributes:['id','name','slug','logo'],required:true}], order:[['createdAt','DESC'],['id','DESC']] };
  const page = optionalPage(req.query);
  if (!page) return success(res,(await ProductPackage.findAll(options)).map(formatAdminPackage));
  const {rows,count}=await ProductPackage.findAndCountAll({...options,limit:page.limit,offset:page.offset,distinct:true});
  return success(res,rows.map(formatAdminPackage),'Đã tải gói sản phẩm.',200,pageMeta(page,count));
};

export const postPackages = async (req, res) => {
  const allowed = ['productId','name','duration','accountType','description','originalPrice','salePrice','warrantyDays','isActive','sortOrder','warrantyMode','sharedUsers'];
  const data = pick(req.body, allowed);
  normalizeWarranty(data);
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
  const allowed = ['productId', 'name', 'duration', 'accountType', 'description', 'originalPrice', 'salePrice', 'warrantyDays', 'isActive','sortOrder','warrantyMode','sharedUsers'];
  const data = { ...pkg.get({ plain: true }), ...pick(req.body, allowed) };
  if(req.body.warrantyMode!==undefined || req.body.duration!==undefined) normalizeWarranty(data);
  validatePackage(data);
  if (!ProductPackage.rawAttributes.accountType.values.includes(data.accountType)) throw new AppError('Loại tài khoản không hợp lệ.', 422);
  if (String(data.productId) !== String(pkg.productId)) throw new AppError('Không thể chuyển gói sang sản phẩm khác.', 422);
  const updated = await sequelize.transaction(async transaction => {
    const locked = await ProductPackage.findByPk(pkg.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!locked) throw new AppError('Gói không tồn tại.', 404);
    for (const key of allowed) if (req.body[key] !== undefined) locked[key] = req.body[key];
    if(req.body.warrantyMode!==undefined || req.body.duration!==undefined) { const warranty=locked.get({plain:true});normalizeWarranty(warranty);locked.warrantyDays=warranty.warrantyDays; }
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
    const combos=await ProductPackage.findAll({where:{isActive:true,components:{[Op.ne]:null}},include:[{model:Product,as:'product',attributes:[],required:true,where:{status:'active'}}],transaction});
    if(combos.some(combo=>Array.isArray(combo.components)&&combo.components.some(c=>Number(c.packageId)===Number(locked.id)))) throw new AppError('Gói đang được sử dụng trong combo đang bán. Hãy bỏ gói khỏi combo trước khi xóa.',409);
    locked.isActive = false;
    await locked.save({ transaction });
    await locked.destroy({transaction});
    return locked;
  });
  await audit(req, 'PACKAGE_DELETED', 'ProductPackage', pkg.id);
  return success(res, null, 'Đã xóa gói sản phẩm, giữ dữ liệu lịch sử.');
};
