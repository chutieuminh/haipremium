import { Op } from 'sequelize';
import { Category, Product, ProductPackage } from '../../models.js';
import { AppError, success } from '../../common/http.js';
import { serializeProduct, serializePackage } from '../../common/serializers.js';
import { actualSalesAttributes, completedSales } from '../../services/productSales.js';
import { escapeLike, pageParams } from '../../services/validation.js';

const productInclude = [
  { model: Category, as: 'category', attributes: ['id', 'code', 'name', 'slug'], required: true, where: { isActive: true } },
  { model: ProductPackage, as: 'packages', required: false, where: { isActive: true } },
];

export const listProducts = async (req, res) => {
  const { page, limit, offset } = pageParams(req.query, 12);
  const where = { status: 'active' };
  const keyword = escapeLike(req.query.q, 100);
  if (keyword) {
    const q = `%${keyword}%`;
    where[Op.or] = [{ name: { [Op.like]: q } }, { shortDescription: { [Op.like]: q } }];
  }
  const order = [['sortOrder','ASC'], ['isFeatured', 'DESC'], [completedSales, 'DESC'], ['id','ASC']];
  const [rows, count] = await Promise.all([
    Product.findAll({ where, attributes: actualSalesAttributes, include: productInclude, order, limit, offset }),
    Product.count({ where, include: [productInclude[0]], distinct: true }),
  ]);
  return success(res, rows.map(serializeProduct), 'Lấy danh sách sản phẩm thành công.', 200, {
    page,
    limit,
    totalItems: count,
    totalPages: Math.max(1, Math.ceil(count / limit)),
  });
};

export const listFeaturedProducts = async (_req, res) => {
  const products = await Product.findAll({ attributes: actualSalesAttributes, where: { status: 'active', isFeatured: true }, include: productInclude, order: [[completedSales, 'DESC']], limit: 12 });
  return success(res, products.map(serializeProduct));
};

export const listBestSellers = async (_req, res) => {
  const products = await Product.findAll({ attributes: actualSalesAttributes, where: { status: 'active', isBestSeller: true }, include: productInclude, order: [[completedSales, 'DESC']], limit: 12 });
  return success(res, products.map(serializeProduct));
};

export const getProduct = async (req, res) => {
  const product = await Product.findOne({
    where: { slug: req.params.slug, status: 'active' },
    attributes: actualSalesAttributes,
    include: productInclude,
  });
  if (!product) throw new AppError('Không tìm thấy sản phẩm.', 404);
  await product.increment('viewCount');
  return success(res, serializeProduct(product));
};

export const listProductPackages = async (req, res) => {
  const product = await Product.findOne({ where: { id: req.params.productId, status: 'active' }, include: [productInclude[0]] });
  if (!product) throw new AppError('Không tìm thấy sản phẩm.', 404);
  const packages = await ProductPackage.findAll({ where: { productId: product.id, isActive: true }, order: [['sortOrder','ASC'],['salePrice', 'ASC'],['id','ASC']] });
  return success(res, packages.map(item=>serializePackage(item)));
};
