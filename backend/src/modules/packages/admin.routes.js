import { body } from 'express-validator';

import { ProductPackage } from "../../models.js";
import { validate } from "../../middleware.js";
import { asyncHandler } from '../../common/http.js';
import { requirePermission } from '../../common/permissions.js';

import { getPackages, postPackages, putPackagesById, deletePackagesById } from "./admin.controller.js";

export default function registerRoutes(router) {
router.get('/packages', requirePermission('packages', 'orders'), asyncHandler(getPackages));

router.post('/packages', requirePermission('packages'), [
  body('productId').isInt({ min: 1 }), body('name').trim().notEmpty(), body('duration').trim().notEmpty(),
  body('accountType').isIn(ProductPackage.rawAttributes.accountType.values),
  body('salePrice').isFloat({ min: 0 }),
], validate, asyncHandler(postPackages));

router.put('/packages/:id', requirePermission('packages'), asyncHandler(putPackagesById));

router.delete('/packages/:id', requirePermission('packages'), asyncHandler(deletePackagesById));
}
