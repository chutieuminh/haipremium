import { asyncHandler } from '../../common/http.js';
import {
  listProducts,
  listFeaturedProducts,
  listBestSellers,
  getProduct,
  listProductPackages,
} from './public.controller.js';

export default function registerPublicProductRoutes(router) {
  router.get('/products', asyncHandler(listProducts));
  router.get('/products/featured/list', asyncHandler(listFeaturedProducts));
  router.get('/products/best-sellers/list', asyncHandler(listBestSellers));
  router.get('/products/featured', asyncHandler(listFeaturedProducts));
  router.get('/products/best-sellers', asyncHandler(listBestSellers));
  router.get('/products/:slug', asyncHandler(getProduct));
  router.get('/products/:productId/packages', asyncHandler(listProductPackages));
}
