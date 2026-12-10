import { body } from 'express-validator';

import { ProductPackage } from "../../models.js";
import { validate } from "../../middleware.js";
import { asyncHandler } from '../../common/http.js';

import { getPackages, postPackages, putPackagesById, deletePackagesById } from "./admin.controller.js";

export default function registerRoutes(router) {
router.get('/packages', asyncHandler(getPackages));

router.post('/packages', [
  body('productId').isInt({ min: 1 }), body('name').trim().notEmpty(), body('duration').trim().notEmpty(),
  body('accountType').isIn(ProductPackage.rawAttributes.accountType.values),
  body('salePrice').isFloat({ min: 0 }),
], validate, asyncHandler(postPackages));

router.put('/packages/:id', asyncHandler(putPackagesById));

router.delete('/packages/:id', asyncHandler(deletePackagesById));
}
