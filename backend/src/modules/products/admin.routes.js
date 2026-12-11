import fs from 'node:fs/promises';
import { imageUpload, verifyImage } from "../../middleware.js";
import { asyncHandler } from '../../common/http.js';

import { sanitizeMultipartFields } from "../admin-shared.js";

import { getCategories, getProducts, postProducts, putProductsById, deleteProductsById } from "./admin.controller.js";

const cleanupFailedUpload = (req, res, next) => {
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if ((!res.writableEnded || res.statusCode >= 400) && req.file && !req.uploadCommitted) {
      void fs.unlink(req.file.path).catch(() => {});
    }
  };
  res.once('finish', cleanup);
  res.once('close', cleanup);
  next();
};

export default function registerRoutes(router) {
router.get('/categories', asyncHandler(getCategories));

router.get('/products', asyncHandler(getProducts));

router.post('/products', imageUpload('products').single('logoFile'), cleanupFailedUpload, verifyImage, sanitizeMultipartFields, asyncHandler(postProducts));

router.put('/products/:id', imageUpload('products').single('logoFile'), cleanupFailedUpload, verifyImage, sanitizeMultipartFields, asyncHandler(putProductsById));

router.delete('/products/:id', asyncHandler(deleteProductsById));
}
