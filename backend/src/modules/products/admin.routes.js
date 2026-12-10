import { imageUpload, verifyImage } from "../../middleware.js";
import { asyncHandler } from '../../common/http.js';

import { sanitizeMultipartFields } from "../admin-shared.js";

import { getProducts, postProducts, putProductsById, deleteProductsById } from "./admin.controller.js";

export default function registerRoutes(router) {
router.get('/products', asyncHandler(getProducts));

router.post('/products', imageUpload('products').single('logoFile'), verifyImage, sanitizeMultipartFields, asyncHandler(postProducts));

router.put('/products/:id', imageUpload('products').single('logoFile'), verifyImage, sanitizeMultipartFields, asyncHandler(putProductsById));

router.delete('/products/:id', asyncHandler(deleteProductsById));
}
