import { Op, fn, col, literal } from 'sequelize';
import { parseDuration } from '../../services/serviceTerms.js';
import { assertAvailableComponents, assertNoActiveComboDependencies } from '../../services/packageAvailability.js';
import { sequelize } from "../../config.js";
import { Product, ProductPackage } from "../../models.js";

import { hasAnyAdminPermission } from '../../common/permissions.js';
import { AppError, success } from '../../common/http.js';
import { audit, buildFieldChanges, pickAuditSnapshot, toPlainAuditRecord } from '../../common/audit.js';

import { escapeLike, validatePackage, pick } from "../../services/validation.js";
import { optionalPage, pageMeta, formatAdminPackage, normalizePackageComponents } from "../admin-shared.js";

function normalizeWarranty(data) {
  if (data.warrantyMode === 'none') {
    data.warrantyDays = 0;
    return;
  }
  if (data.warrantyMode === 'full') {
    const parsed = parseDuration(data.duration, true);
    if (parsed) {
      const parts = parsed.parts || [parsed];
      const totalDays = parts.reduce(
        (sum, part) => sum + part.amount * (part.unit === 'year' ? 365 : part.unit === 'month' ? 30 : 1),
        0,
      );
      if (totalDays > 0) data.warrantyDays = totalDays;
    }
  }
}

export const getPackages = async (req, res) => {
  const serialize = row => { const data = formatAdminPackage(row); if (!hasAnyAdminPermission(req.user, ["packages", "finance"])) delete data.costPrice; return data; };
  const where = {};
  if (req.query.productId && req.query.productId!=='all') where.productId = req.query.productId;
  if(req.query.status==='active'||req.query.status==='inactive')where.isActive=req.query.status==='active';
  const combo=literal('JSON_LENGTH(ProductPackage.components)>0');
  if(req.query.status==='combo')where[Op.and]=[combo];
  if (req.query.q) { const q = '%' + escapeLike(req.query.q) + '%'; where[Op.or] = [{name:{[Op.like]:q}},{duration:{[Op.like]:q}},{accountType:{[Op.like]:q}},{description:{[Op.like]:q}},{'$product.name$':{[Op.like]:q}}]; }
  const sorts={product:[[{model:Product,as:'product'},'name','ASC']],price_asc:[['salePrice','ASC']],price_desc:[['salePrice','DESC']],warranty:[['warrantyDays','DESC']],name:[['name','ASC']]};
  const options = { where, include: [{model:Product,as:'product',attributes:['id','name','slug','logo','status'],required:true}], order:[...(Object.hasOwn(sorts,req.query.sort)?sorts[req.query.sort]:[['createdAt','DESC']]),['id','DESC']] };
  const page = optionalPage(req.query);
  if (!page) return success(res,(await ProductPackage.findAll(options)).map(serialize));
  const {rows,count}=await ProductPackage.findAndCountAll({...options,limit:page.limit,offset:page.offset,distinct:true});
  const meta=pageMeta(page,count);
  if(req.query.summary==='true'){
    const include=[{model:Product,as:'product',attributes:[],required:true}];
    const [total,active,comboCount,groups]=await Promise.all([
      ProductPackage.count({include}),ProductPackage.count({include,where:{isActive:true}}),
      ProductPackage.count({include,where:combo}),
      ProductPackage.findAll({include,attributes:['productId',[fn('COUNT',col('ProductPackage.id')),'count']],group:['ProductPackage.productId'],raw:true})
    ]);
    meta.summary={total,active,inactive:total-active,combo:comboCount,productCounts:Object.fromEntries(groups.map(r=>[r.productId,Number(r.count)]))};
  }
  return success(res,rows.map(serialize),'Đã tải gói sản phẩm.',200,meta);
};

export const postPackages = async (req, res) => {
  const allowed = ['productId','name','duration','accountType','description','originalPrice','salePrice','costPrice','warrantyDays','isActive','sortOrder','warrantyMode','sharedUsers'];
  const data = pick(req.body, allowed);
  if (data.isActive !== undefined && typeof data.isActive !== 'boolean') throw new AppError('Trạng thái gói không hợp lệ.', 422);
  if (typeof data.description === 'string' && data.description.length > 65000) throw new AppError('Mô tả gói quá dài.', 422);
  if (typeof data.name === 'string') data.name = data.name.trim();
  if (typeof data.duration === 'string') data.duration = data.duration.trim();
  normalizeWarranty(data);
  validatePackage(data);
  if (!parseDuration(data.duration,true)) throw new AppError('Thời lượng phải là số nguyên ngày, tháng hoặc năm (ví dụ: 1 năm 3 tháng).',422);
  const pkg = await sequelize.transaction(async transaction => {
    if (!await Product.findByPk(data.productId, { transaction })) throw new AppError('Sản phẩm không tồn tại.', 422);
    data.components = await normalizePackageComponents(req.body.components, data.productId, transaction);
    data.stock = 0;
    return ProductPackage.create(data, { transaction });
  });
  await audit(req, 'PACKAGE_CREATED', 'ProductPackage', pkg.id, {
    targetLabel: pkg.name,
    snapshot: pickAuditSnapshot(pkg, ['productId', 'name', 'duration', 'accountType', 'salePrice', 'originalPrice', 'costPrice', 'warrantyDays', 'warrantyMode', 'isActive']),
  });
  return success(res, formatAdminPackage(pkg), 'Đã thêm gói sản phẩm.', 201);
};

export const putPackagesById = async (req, res) => {
  if (req.body.isActive !== undefined && typeof req.body.isActive !== 'boolean') throw new AppError('Trạng thái gói không hợp lệ.', 422);
  if (typeof req.body.description === 'string' && req.body.description.length > 65000) throw new AppError('Mô tả gói quá dài.', 422);
  const pkg = await ProductPackage.findByPk(req.params.id);
  if (!pkg) throw new AppError('Không tìm thấy gói sản phẩm.', 404);
  const allowed = ['productId', 'name', 'duration', 'accountType', 'description', 'originalPrice', 'salePrice', 'costPrice', 'warrantyDays', 'isActive','sortOrder','warrantyMode','sharedUsers'];
  const incoming = pick(req.body, allowed);
  if (typeof incoming.name === 'string') incoming.name = incoming.name.trim();
  if (typeof incoming.duration === 'string') incoming.duration = incoming.duration.trim();
  const data = { ...pkg.get({ plain: true }), ...incoming };
  if(req.body.warrantyMode!==undefined || req.body.duration!==undefined) normalizeWarranty(data);
  validatePackage(data);
  if (!ProductPackage.rawAttributes.accountType.values.includes(data.accountType)) throw new AppError('Loại tài khoản không hợp lệ.', 422);
  if (String(data.productId) !== String(pkg.productId)) throw new AppError('Không thể chuyển gói sang sản phẩm khác.', 422);
  const { updated, changes } = await sequelize.transaction(async transaction => {
    const locked = await ProductPackage.findByPk(pkg.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!locked) throw new AppError('Gói không tồn tại.', 404);
    const before = toPlainAuditRecord(locked);
    const prevDuration = locked.duration;
    for (const key of allowed) if (incoming[key] !== undefined) locked[key] = incoming[key];
    if(incoming.duration!==undefined && incoming.duration!==prevDuration && !parseDuration(incoming.duration,true)) throw new AppError('Thời lượng gói không hợp lệ.',422);
    if(incoming.warrantyMode!==undefined || incoming.duration!==undefined) { const warranty=locked.get({plain:true});normalizeWarranty(warranty);locked.warrantyDays=warranty.warrantyDays; }
    if (req.body.components !== undefined) locked.components = await normalizePackageComponents(req.body.components, locked.productId, transaction);
    locked.stock = 0;
    validatePackage(locked.get({ plain: true }));
    if (!locked.isActive || locked.components?.length) await assertNoActiveComboDependencies([locked.id], transaction);
    if (locked.isActive) await assertAvailableComponents(locked, transaction);
    await locked.save({ transaction });
    return {
      updated: locked,
      changes: buildFieldChanges(before, locked, [...allowed, 'components']),
    };
  });
  await audit(req, 'PACKAGE_UPDATED', 'ProductPackage', pkg.id, {
    targetLabel: updated.name,
    changes,
  });
  return success(res, formatAdminPackage(updated), 'Đã cập nhật gói sản phẩm.');
};

export const deletePackagesById = async (req, res) => {
  const pkg = await sequelize.transaction(async transaction => {
    const locked = await ProductPackage.findByPk(req.params.id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!locked) throw new AppError('Không tìm thấy gói sản phẩm.', 404);
    await assertNoActiveComboDependencies([locked.id], transaction);
    locked.isActive = false;
    await locked.save({ transaction });
    await locked.destroy({transaction});
    return locked;
  });
  await audit(req, 'PACKAGE_DELETED', 'ProductPackage', pkg.id, {
    targetLabel: pkg.name,
    snapshot: pickAuditSnapshot(pkg, ['productId', 'name', 'duration', 'salePrice', 'costPrice']),
  });
  return success(res, null, 'Đã xóa gói sản phẩm, giữ dữ liệu lịch sử.');
};
