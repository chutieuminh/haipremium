import { actualSalesAttributes } from "../../services/productSales.js";

import path from 'node:path';
import slugify from 'slugify';

import { Op } from 'sequelize';

import { Category, Product } from "../../models.js";

import { AppError, audit, serializeProduct, success } from "../../utils.js";

import { pageParams, validateMoney } from "../../services/validation.js";
import { productInclude } from "../admin-shared.js";

export const getProducts = async (req, res) => {
  const { page, limit, offset } = pageParams(req.query);
  const where = {};
  if (req.query.q) where.name = { [Op.like]: `%${req.query.q}%` };
  if (req.query.status) where.status = req.query.status;
  const { rows, count } = await Product.findAndCountAll({ where, attributes: actualSalesAttributes, include: productInclude, distinct: true, limit, offset, order: [['createdAt', 'DESC'], ['id','DESC']], paranoid: false });
  return success(res, rows.map(serializeProduct), 'Lấy danh sách sản phẩm thành công.', 200, { page, limit, totalItems: count, totalPages: Math.ceil(count / limit) || 1 });
};

export const postProducts = async (req, res) => {
  const payload = req.body;
  if (typeof payload.name !== 'string' || !payload.name.trim() || payload.name.length > 180) throw new AppError('Tên sản phẩm là bắt buộc.', 422);
  const defaultCategory = payload.categoryId
    ? await Category.findByPk(payload.categoryId)
    : await Category.findOne({ where: { isActive: true }, order: [['id', 'ASC']] });
  if (!defaultCategory) throw new AppError('Không thể tạo sản phẩm với thiết lập hiện tại.', 422);
  for (const key of ['originalPrice','basePrice']) if (payload[key] !== undefined) validateMoney(payload[key], key);
  if (payload.status !== undefined && !['active','inactive'].includes(payload.status)) throw new AppError('Trạng thái sản phẩm không hợp lệ.', 422);
  const logo = req.file ? `/uploads/products/${path.basename(req.file.path)}` : payload.logo;
  const product = await Product.create({
    categoryId: defaultCategory.id,
    name: payload.name,
    slug: payload.slug || slugify(payload.name, { lower: true, strict: true, locale: 'vi' }),
    shortDescription: payload.shortDescription,
    description: payload.description,
    logo,
    originalPrice: Number(payload.originalPrice || 0),
    basePrice: Number(payload.basePrice || 0),
    status: payload.status || 'active',
    isFeatured: String(payload.isFeatured) === 'true',
    isBestSeller: String(payload.isBestSeller) === 'true',
    warrantyDescription: payload.warrantyDescription,
    usageInstructions: payload.usageInstructions,
    terms: payload.terms,
    features: payload.features ? (typeof payload.features === 'string' ? payload.features.split('\n').filter(Boolean) : payload.features) : [],
    badge: payload.badge,
    seoTitle: payload.seoTitle,
    seoDescription: payload.seoDescription,
  });
  const fresh = await Product.findByPk(product.id, { attributes: actualSalesAttributes, include: productInclude });
  await audit(req, 'PRODUCT_CREATED', 'Product', product.id);
  return success(res, serializeProduct(fresh), 'Đã thêm sản phẩm.', 201);
};

export const putProductsById = async (req, res) => {
  const product = await Product.findByPk(req.params.id, { paranoid: false });
  if (!product) throw new AppError('Không tìm thấy sản phẩm.', 404);
  const payload = req.body;
  if (payload.categoryId !== undefined && !await Category.findByPk(payload.categoryId)) throw new AppError('Danh mục không tồn tại.', 422);
  for (const key of ['originalPrice','basePrice']) if (payload[key] !== undefined) validateMoney(payload[key], key);
  if (payload.status !== undefined && !['active','inactive'].includes(payload.status)) throw new AppError('Trạng thái sản phẩm không hợp lệ.', 422);
  if (payload.name !== undefined && (typeof payload.name !== 'string' || !payload.name.trim() || payload.name.length > 180)) throw new AppError('Tên sản phẩm không hợp lệ.', 422);
  const textFields = ['name', 'slug', 'shortDescription', 'description', 'status', 'warrantyDescription', 'usageInstructions', 'terms', 'badge', 'seoTitle', 'seoDescription'];
  for (const field of textFields) if (payload[field] !== undefined) product[field] = payload[field];
  if (payload.categoryId !== undefined) product.categoryId = Number(payload.categoryId);
  if (payload.originalPrice !== undefined) product.originalPrice = Number(payload.originalPrice);
  if (payload.basePrice !== undefined) product.basePrice = Number(payload.basePrice);
  if (payload.isFeatured !== undefined) product.isFeatured = String(payload.isFeatured) === 'true' || payload.isFeatured === true;
  if (payload.isBestSeller !== undefined) product.isBestSeller = String(payload.isBestSeller) === 'true' || payload.isBestSeller === true;
  if (payload.features !== undefined) product.features = typeof payload.features === 'string' ? payload.features.split('\n').filter(Boolean) : payload.features;
  if (req.file) product.logo = `/uploads/products/${path.basename(req.file.path)}`;
  else if (payload.logo !== undefined) product.logo = payload.logo;
  await product.save();
  const fresh = await Product.findByPk(product.id, { attributes: actualSalesAttributes, include: productInclude, paranoid: false });
  await audit(req, 'PRODUCT_UPDATED', 'Product', product.id);
  return success(res, serializeProduct(fresh), 'Đã cập nhật sản phẩm.');
};

export const deleteProductsById = async (req, res) => {
  const product = await Product.findByPk(req.params.id);
  if (!product) throw new AppError('Không tìm thấy sản phẩm.', 404);
  await product.destroy();
  await audit(req, 'PRODUCT_DELETED', 'Product', product.id);
  return success(res, null, 'Đã xóa mềm sản phẩm.');
};
