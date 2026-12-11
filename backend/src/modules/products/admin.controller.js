import fs from 'node:fs/promises';
import path from 'node:path';
import slugify from 'slugify';
import { Op, fn, literal } from 'sequelize';

import { env, sequelize } from '../../config.js';
import { assertNoActiveComboDependencies, assertAvailableComponents } from '../../services/packageAvailability.js';
import { actualSalesAttributes, completedSales } from "../../services/productSales.js";
import { Category, Product, ProductPackage } from "../../models.js";
import { AppError, success } from '../../common/http.js';
import { audit, buildFieldChanges, pickAuditSnapshot, toPlainAuditRecord } from '../../common/audit.js';
import { serializeProduct } from '../../common/serializers.js';
import { escapeLike, pageParams, validateMoney } from "../../services/validation.js";
import { productInclude } from "../admin-shared.js";

const validateLogoValue = (logo) => {
  if (logo == null || logo === '') return logo;
  if (typeof logo !== 'string' || logo.length > 255) {
    throw new AppError('Đường dẫn logo không hợp lệ.', 422);
  }
  const trimmed = logo.trim();
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/logo/') || trimmed.startsWith('/assets/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (!['https:', 'http:'].includes(parsed.protocol)) throw new Error();
    return trimmed;
  } catch {
    throw new AppError('Đường dẫn logo phải là đường dẫn nội bộ hoặc URL http(s) hợp lệ.', 422);
  }
};

const validateProductTextLimits = (payload) => {
  const limits = [
    ['shortDescription', 500, 'Mô tả ngắn'],
    ['badge', 80, 'Nhãn sản phẩm'],
    ['seoTitle', 190, 'Tiêu đề SEO'],
    ['seoDescription', 500, 'Mô tả SEO'],
  ];
  for (const [key, max, label] of limits) {
    if (payload[key] !== undefined && payload[key] !== null) {
      if (typeof payload[key] !== 'string' || payload[key].length > max) {
        throw new AppError(`${label} không được vượt quá ${max} ký tự.`, 422);
      }
    }
  }
};

const removeUploadedLogo = async (logoPath) => {
  if (typeof logoPath !== 'string' || !logoPath.startsWith('/uploads/products/')) return;
  const filename = path.basename(logoPath);
  if (!filename || filename !== logoPath.slice('/uploads/products/'.length)) return;
  const fullPath = path.join(env.uploadDir, 'products', filename);
  await fs.unlink(fullPath).catch(() => {});
};

export const getCategories = async (_req, res) => {
  const categories = await Category.findAll({
    where: { isActive: true },
    attributes: ['id', 'code', 'name', 'slug', 'isActive'],
    order: [['id', 'ASC']],
  });
  return success(res, categories, 'Đã tải danh mục sản phẩm.');
};

export const getProducts = async (req, res) => {
  const { page, limit, offset } = pageParams(req.query);
  const where = {};
  if (req.query.q) {
    const q = `%${escapeLike(req.query.q)}%`;
    where[Op.or] = [{ name: { [Op.like]: q } }, { slug: { [Op.like]: q } }, { shortDescription: { [Op.like]: q } }];
  }
  if (['active','inactive'].includes(req.query.status)) where.status = req.query.status;
  const price=literal('(SELECT COALESCE(MIN(pp.salePrice), Product.basePrice) FROM product_packages pp WHERE pp.productId=Product.id AND pp.isActive=1 AND pp.deletedAt IS NULL)');
  const sorts={sold:[[completedSales,'DESC']],price_desc:[[price,'DESC']],price_asc:[[price,'ASC']],name:[['name','ASC']]};
  const order=[...(Object.hasOwn(sorts,req.query.sort)?sorts[req.query.sort]:[['createdAt','DESC']]),['id','DESC']];
  const { rows, count } = await Product.findAndCountAll({ where, attributes: actualSalesAttributes, include: productInclude, distinct: true, limit, offset, order });
  const meta={page,limit,totalItems:count,totalPages:Math.ceil(count/limit)||1};
  if(req.query.summary==='true'){
    const [total,active,featured,sales]=await Promise.all([
      Product.count(),Product.count({where:{status:'active'}}),
      Product.count({where:{[Op.or]:[{isFeatured:true},{isBestSeller:true},{badge:{[Op.not]:null,[Op.ne]:''}}]}}),
      Product.findAll({attributes:[[fn('SUM',completedSales),'sold']],raw:true})
    ]);
    meta.summary={total,active,hidden:total-active,featured,sold:Number(sales[0]?.sold)||0};
  }
  return success(res, rows.map(serializeProduct), 'Đã tải sản phẩm.',200,meta);
};

export const postProducts = async (req, res) => {
  const payload = req.body;
  if(payload.sortOrder !== undefined && (!Number.isSafeInteger(Number(payload.sortOrder)) || Number(payload.sortOrder)<0 || Number(payload.sortOrder)>4294967295)) throw new AppError('Thứ tự hiển thị không hợp lệ.',422);
  if (typeof payload.name !== 'string' || !payload.name.trim() || payload.name.trim().length > 180) throw new AppError('Tên sản phẩm là bắt buộc (tối đa 180 ký tự).', 422);
  validateProductTextLimits(payload);
  const defaultCategory = payload.categoryId
    ? await Category.findOne({ where: { id: payload.categoryId, isActive: true } })
    : await Category.findOne({ where: { isActive: true }, order: [['id', 'ASC']] });
  if (!defaultCategory) throw new AppError('Danh mục không tồn tại hoặc đã bị tắt.', 422);
  for (const key of ['originalPrice','basePrice']) if (payload[key] !== undefined) validateMoney(payload[key], key);
  if (payload.status !== undefined && !['active','inactive'].includes(payload.status)) throw new AppError('Trạng thái sản phẩm không hợp lệ.', 422);
  const logo = req.file ? `/uploads/products/${path.basename(req.file.path)}` : validateLogoValue(payload.logo);
  const name = payload.name.trim();
  const rawSlug = typeof payload.slug === 'string' && payload.slug.trim()
    ? slugify(payload.slug, { lower: true, strict: true, locale: 'vi' })
    : slugify(name, { lower: true, strict: true, locale: 'vi' });
  const slug = rawSlug || `san-pham-${Date.now()}`;
  const product = await Product.create({
    categoryId: defaultCategory.id,
    name,
    sortOrder: Number(payload.sortOrder || 0),
    slug,
    shortDescription: payload.shortDescription,
    description: payload.description,
    logo,
    originalPrice: Number(payload.originalPrice || 0),
    basePrice: Number(payload.basePrice || 0),
    status: payload.status || 'active',
    isFeatured: String(payload.isFeatured) === 'true' || payload.isFeatured === true,
    isBestSeller: String(payload.isBestSeller) === 'true' || payload.isBestSeller === true,
    warrantyDescription: payload.warrantyDescription,
    usageInstructions: payload.usageInstructions,
    terms: payload.terms,
    features: payload.features ? (typeof payload.features === 'string' ? payload.features.split('\n').filter(Boolean) : Array.isArray(payload.features) ? payload.features.filter((x) => typeof x === 'string') : []) : [],
    badge: payload.badge ? String(payload.badge).trim() : null,
    seoTitle: payload.seoTitle,
    seoDescription: payload.seoDescription,
  });
  req.uploadCommitted = Boolean(req.file);
  const fresh = await Product.findByPk(product.id, { attributes: actualSalesAttributes, include: productInclude });
  await audit(req, 'PRODUCT_CREATED', 'Product', product.id, {
    targetLabel: product.name,
    snapshot: pickAuditSnapshot(product, ['name', 'slug', 'basePrice', 'originalPrice', 'status', 'isFeatured', 'isBestSeller', 'badge', 'sortOrder']),
  });
  return success(res, serializeProduct(fresh), 'Đã thêm sản phẩm.', 201);
};

export const putProductsById = async (req, res) => {
  const payload = req.body;
  if(payload.sortOrder !== undefined && (!Number.isSafeInteger(Number(payload.sortOrder)) || Number(payload.sortOrder)<0 || Number(payload.sortOrder)>4294967295)) throw new AppError('Thứ tự hiển thị không hợp lệ.',422);
  if (payload.categoryId !== undefined && !await Category.findOne({ where: { id: payload.categoryId, isActive: true } })) throw new AppError('Danh mục không tồn tại hoặc đã bị tắt.', 422);
  for (const key of ['originalPrice','basePrice']) if (payload[key] !== undefined) validateMoney(payload[key], key);
  if (payload.status !== undefined && !['active','inactive'].includes(payload.status)) throw new AppError('Trạng thái sản phẩm không hợp lệ.', 422);
  if (payload.name !== undefined && (typeof payload.name !== 'string' || !payload.name.trim() || payload.name.trim().length > 180)) throw new AppError('Tên sản phẩm không hợp lệ.', 422);
  validateProductTextLimits(payload);
  const nextLogo = req.file ? `/uploads/products/${path.basename(req.file.path)}` : (payload.logo !== undefined ? validateLogoValue(payload.logo) : undefined);

  const PRODUCT_AUDIT_FIELDS = [
    'name', 'slug', 'categoryId', 'status', 'basePrice', 'originalPrice',
    'sortOrder', 'isFeatured', 'isBestSeller', 'badge', 'logo',
    'shortDescription', 'description', 'warrantyDescription', 'usageInstructions', 'terms',
  ];

  const { product, replacedLogo, changes } = await sequelize.transaction(async (transaction) => {
    const locked = await Product.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!locked) throw new AppError('Không tìm thấy sản phẩm.', 404);
    const before = toPlainAuditRecord(locked);
    const oldLogo = locked.logo;
    const textFields = ['shortDescription', 'description', 'status', 'warrantyDescription', 'usageInstructions', 'terms', 'seoTitle', 'seoDescription'];
    for (const field of textFields) if (payload[field] !== undefined) locked[field] = payload[field];
    if (payload.name !== undefined) locked.name = payload.name.trim();
    if (payload.badge !== undefined) locked.badge = payload.badge ? String(payload.badge).trim() : null;
    if (payload.slug !== undefined && String(payload.slug).trim()) {
      const cleanedSlug = slugify(String(payload.slug), { lower: true, strict: true, locale: 'vi' });
      if (cleanedSlug) locked.slug = cleanedSlug;
    }
    if (payload.categoryId !== undefined) locked.categoryId = Number(payload.categoryId);
    if (payload.originalPrice !== undefined) locked.originalPrice = Number(payload.originalPrice);
    if (payload.basePrice !== undefined) locked.basePrice = Number(payload.basePrice);
    if (payload.sortOrder !== undefined) locked.sortOrder = Number(payload.sortOrder);
    if (payload.isFeatured !== undefined) locked.isFeatured = String(payload.isFeatured) === 'true' || payload.isFeatured === true;
    if (payload.isBestSeller !== undefined) locked.isBestSeller = String(payload.isBestSeller) === 'true' || payload.isBestSeller === true;
    if (payload.features !== undefined) locked.features = typeof payload.features === 'string' ? payload.features.split('\n').filter(Boolean) : Array.isArray(payload.features) ? payload.features.filter((x) => typeof x === 'string') : [];
    if (nextLogo !== undefined) locked.logo = nextLogo;
    if (payload.status === 'inactive') {
      const packages = await ProductPackage.findAll({ where: { productId: locked.id }, attributes: ['id'], transaction });
      await assertNoActiveComboDependencies(packages.map(pkg => pkg.id), transaction, locked.id);
    }
    if (payload.status === 'active') {
      const packages = await ProductPackage.findAll({ where: { productId: locked.id, isActive: true }, transaction });
      for (const pkg of packages) await assertAvailableComponents(pkg, transaction);
    }
    await locked.save({ transaction });
    const after = toPlainAuditRecord(locked);
    return {
      product: locked,
      replacedLogo: nextLogo !== undefined && oldLogo && oldLogo !== nextLogo ? oldLogo : null,
      changes: buildFieldChanges(before, after, PRODUCT_AUDIT_FIELDS),
    };
  });

  req.uploadCommitted = Boolean(req.file);
  if (replacedLogo) void removeUploadedLogo(replacedLogo);
  const fresh = await Product.findByPk(product.id, { attributes: actualSalesAttributes, include: productInclude, paranoid: false });
  await audit(req, 'PRODUCT_UPDATED', 'Product', product.id, {
    targetLabel: product.name,
    changes,
  });
  return success(res, serializeProduct(fresh), 'Đã cập nhật sản phẩm.');
};

export const deleteProductsById = async (req, res) => {
  const product = await sequelize.transaction(async (transaction) => {
    const locked = await Product.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!locked) throw new AppError('Không tìm thấy sản phẩm.', 404);
    const packages = await ProductPackage.findAll({ where: { productId: locked.id }, attributes: ['id'], transaction, lock: transaction.LOCK.UPDATE });
    await assertNoActiveComboDependencies(packages.map((p) => p.id), transaction, locked.id);
    if (packages.length) {
      await ProductPackage.update({ isActive: false }, { where: { productId: locked.id }, transaction });
      await ProductPackage.destroy({ where: { productId: locked.id }, transaction });
    }
    await locked.destroy({ transaction });
    return locked;
  });
  await audit(req, 'PRODUCT_DELETED', 'Product', product.id, {
    targetLabel: product.name,
    snapshot: pickAuditSnapshot(product, ['name', 'slug', 'basePrice', 'status']),
  });
  return success(res, null, 'Đã xóa mềm sản phẩm.');
};
