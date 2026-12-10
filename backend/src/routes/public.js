import { actualSalesAttributes, completedSales } from '../services/productSales.js';
import express from 'express';
import { Op, fn, col, literal, where as sqlWhere } from 'sequelize';
import { Category, Product, ProductPackage, Setting } from '../models.js';
import { asyncHandler, AppError, serializeProduct, success } from '../utils.js';
import { pageParams, validateMoney } from '../services/validation.js';

const router = express.Router();
const productInclude = [
  { model: Category, as: 'category', attributes: ['id', 'code', 'name', 'slug'], required: true, where: { isActive: true } },
  { model: ProductPackage, as: 'packages', required: false, where: { isActive: true } },
];

router.get('/products', asyncHandler(async (req, res) => {
  const { page, limit, offset } = pageParams(req.query, 12);
  const where = { status: 'active' };
  if (req.query.q) {
    const q = `%${String(req.query.q).trim()}%`;
    where[Op.or] = [{ name: { [Op.like]: q } }, { shortDescription: { [Op.like]: q } }];
  }
  if (req.query.featured === 'true') where.isFeatured = true;
  if (req.query.bestSeller === 'true') where.isBestSeller = true;
  const effectivePrice = literal('(SELECT COALESCE(MIN(pp.salePrice), Product.basePrice) FROM product_packages pp WHERE pp.productId = Product.id AND pp.isActive = 1)');
  const conditions = [];
  if (req.query.maxPrice !== undefined) { validateMoney(req.query.maxPrice, 'maxPrice'); conditions.push(sqlWhere(effectivePrice, { [Op.lte]: Number(req.query.maxPrice) })); }
  if (req.query.stock === 'true') conditions.push(literal('EXISTS (SELECT 1 FROM product_packages pp WHERE pp.productId = Product.id AND pp.isActive = 1)'));
  const originalPrice = literal('(COALESCE((SELECT pp.originalPrice FROM product_packages pp WHERE pp.productId = Product.id AND pp.isActive = 1 ORDER BY pp.salePrice ASC, pp.id ASC LIMIT 1), Product.originalPrice))');
  if (req.query.sale === 'true') conditions.push(sqlWhere(originalPrice, { [Op.gt]: effectivePrice }));
  const badgeValues = { hot: ['hot','nổi bật'], 'best-seller': ['bán chạy','ban chay'], new: ['mới','moi'] };
  const badges = String(req.query.badges || '').split(',').flatMap(b => Object.hasOwn(badgeValues,b) ? badgeValues[b] : []);
  if (badges.length) conditions.push(sqlWhere(fn('LOWER', fn('TRIM', col('Product.badge'))), { [Op.in]: badges }));
  if (conditions.length) where[Op.and] = conditions;

  const orderMap = {
    'price-asc': [[effectivePrice, 'ASC']],
    'price-desc': [[effectivePrice, 'DESC']],
    popular: [[completedSales, 'DESC']],
    rating: [['averageRating', 'DESC']],
    newest: [['createdAt', 'DESC']],
    discount: [[literal('(COALESCE((SELECT pp.originalPrice - pp.salePrice FROM product_packages pp WHERE pp.productId = Product.id AND pp.isActive = 1 ORDER BY pp.salePrice ASC, pp.id ASC LIMIT 1), Product.originalPrice - Product.basePrice))'), 'DESC']],
    featured: [['isFeatured', 'DESC'], [completedSales, 'DESC']],
  };
  const order = [...(Object.hasOwn(orderMap, req.query.sort) ? orderMap[req.query.sort] : orderMap.featured), ['id','ASC']];
  const [{ rows, count }, maxCatalogPrice] = await Promise.all([
    Product.findAndCountAll({ where, attributes: actualSalesAttributes, include: productInclude, distinct: true, order, limit, offset }),
    req.query.facets === 'true' ? Promise.all([
      ProductPackage.max('salePrice', {where:{isActive:true}}),
      Product.max('basePrice', {where:{status:'active'}}),
    ]).then(values => Math.max(...values.map(value => Number(value || 0)))) : undefined,
  ]);
  return success(res, rows.map(serializeProduct), 'Lấy danh sách sản phẩm thành công.', 200, {
    maxCatalogPrice,
    page,
    limit,
    totalItems: count,
    totalPages: Math.max(1, Math.ceil(count / limit)),
  });
}));

router.get('/products/featured/list', asyncHandler(async (_req, res) => {
  const products = await Product.findAll({ attributes: actualSalesAttributes, where: { status: 'active', isFeatured: true }, include: productInclude, order: [[completedSales, 'DESC']], limit: 12 });
  return success(res, products.map(serializeProduct));
}));

router.get('/products/best-sellers/list', asyncHandler(async (_req, res) => {
  const products = await Product.findAll({ attributes: actualSalesAttributes, where: { status: 'active', isBestSeller: true }, include: productInclude, order: [[completedSales, 'DESC']], limit: 12 });
  return success(res, products.map(serializeProduct));
}));


router.get('/products/featured', asyncHandler(async (_req, res) => {
  const products = await Product.findAll({ attributes: actualSalesAttributes, where: { status: 'active', isFeatured: true }, include: productInclude, order: [[completedSales, 'DESC']], limit: 12 });
  return success(res, products.map(serializeProduct));
}));

router.get('/products/best-sellers', asyncHandler(async (_req, res) => {
  const products = await Product.findAll({ attributes: actualSalesAttributes, where: { status: 'active', isBestSeller: true }, include: productInclude, order: [[completedSales, 'DESC']], limit: 12 });
  return success(res, products.map(serializeProduct));
}));

router.get('/products/:slug', asyncHandler(async (req, res) => {
  const product = await Product.findOne({
    where: { slug: req.params.slug, status: 'active' },
    attributes: actualSalesAttributes,
    include: productInclude,
  });
  if (!product) throw new AppError('Không tìm thấy sản phẩm.', 404);
  await product.increment('viewCount');
  return success(res, serializeProduct(product));
}));

router.get('/products/:productId/packages', asyncHandler(async (req, res) => {
  const product = await Product.findOne({ where: { id: req.params.productId, status: 'active' }, include: [productInclude[0]] });
  if (!product) throw new AppError('Không tìm thấy sản phẩm.', 404);
  const packages = await ProductPackage.findAll({ where: { productId: product.id, isActive: true }, order: [['salePrice', 'ASC']] });
  return success(res, packages);
}));

router.get('/settings/public', asyncHandler(async (_req, res) => {
  const allowed = ['site_name', 'slogan', 'support_email', 'hotline', 'facebook_url', 'zalo_url', 'warranty_policy', 'terms'];
  const settings = await Setting.findAll({ where: { key: allowed, type: { [Op.ne]: 'secret' } } });
  return success(res, Object.fromEntries(settings.map((item) => [item.key, item.value])));
}));

export default router;
