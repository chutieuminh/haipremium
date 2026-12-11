import { Category, OrderItem, Product, ProductPackage, User } from "../models.js";

import { AppError } from '../common/http.js';
import { numberValue } from '../common/serializers.js';

import { pageParams } from "../services/validation.js";

export const sanitizeMultipartFields = (req, _res, next) => {
  if (req.is('multipart/form-data') && req.body && typeof req.body === 'object') {
    req.body = Object.fromEntries(Object.entries(req.body).map(([key, value]) => [
      key,
      typeof value === 'string' ? value.replaceAll('<', '&lt;').replaceAll('>', '&gt;').replace(/javascript:/gi, '') : value,
    ]));
  }
  next();
};

export const productInclude = [
  { model: Category, as: 'category' },
  { model: ProductPackage, as: 'packages', required: false },
];

export const optionalPage = query => query.page !== undefined || query.limit !== undefined ? pageParams(query) : null;

export const pageMeta = (page, count) => ({ page: page.page, limit: page.limit, totalItems: count, totalPages: Math.max(1, Math.ceil(count / page.limit)) });

export const formatAdminPackage = item => {
  const { stock: _stock, ...data } = item.get ? item.get({ plain: true }) : item;
  return { ...data, costPrice: data.costPrice == null ? null : numberValue(data.costPrice), salePrice: numberValue(item.salePrice), originalPrice: numberValue(item.originalPrice) };
};

export const normalizePackageComponents = async (components, productId, transaction) => {
  if (components == null || (Array.isArray(components) && components.length === 0)) return null;
  if (!Array.isArray(components) || components.length > 12) throw new AppError('Combo cần từ 1 đến 12 gói thành phần.', 422);
  const quantities = new Map();
  for (const item of components) {
    const packageId = Number(item?.packageId);
    const quantity = Number(item?.quantity ?? 1);
    if (!Number.isSafeInteger(packageId) || packageId < 1 || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 99)
      throw new AppError('Gói thành phần hoặc số lượng không hợp lệ.', 422);
    quantities.set(packageId, Math.min(99, (quantities.get(packageId) || 0) + quantity));
  }
  const packages = await ProductPackage.findAll({
    where: { id: [...quantities.keys()], isActive: true },
    include: [{ model: Product, as: 'product', attributes: ['id', 'name', 'slug'], where: { status: 'active' }, include: [{ model: Category, as: 'category', attributes: ['id'], where: { isActive: true } }] }],
    transaction,
    ...(transaction && { lock: transaction.LOCK.UPDATE }),
    order: [['id', 'ASC']],
  });
  if (packages.length !== quantities.size) throw new AppError('Một hoặc nhiều gói thành phần không còn hoạt động.', 422);
  if (packages.some(item => Number(item.productId) === Number(productId) || (item.components || []).length > 0))
    throw new AppError('Combo không thể chứa chính nó hoặc một combo khác.', 422);
  return packages.map(item => ({
    packageId: item.id,
    productId: item.productId,
    productName: item.product?.name || '',
    productSlug: item.product?.slug || '',
    packageName: item.name,
    accountType: item.accountType,
    quantity: quantities.get(item.id),
  }));
};

export const orderInclude = [
  { model: User, as: 'user', attributes: ['id', 'fullName', 'email', 'phone'] },
  { model: OrderItem, as: 'items', include: [
    { model: Product, as: 'product', paranoid: false, include: productInclude },
    { model: ProductPackage, as: 'package', paranoid: false },

  ] },
];
