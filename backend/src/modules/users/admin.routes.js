import { body } from 'express-validator';

import { validate } from "../../middleware.js";
import { asyncHandler } from '../../common/http.js';
import { requirePermission } from '../../common/permissions.js';
import { isValidPhoneNumber, normalizeEmailAddress, normalizePhoneNumber } from '../../services/validation.js';

import { getUsers, postUsers, putUsersById, putUsersByIdStatus, deleteUsersById } from "./admin.controller.js";

export default function registerRoutes(router) {
router.get('/users', requirePermission('users', 'orders'), asyncHandler(getUsers));

router.post('/users', requirePermission('users'), [
  body('fullName').isString().trim().isLength({ min: 2, max: 120 }),
  body('email').isString().trim().isLength({ max: 190 }).isEmail().customSanitizer(normalizeEmailAddress),
  body('phone').optional({ values: 'falsy' }).isString().trim().custom((value) => isValidPhoneNumber(value)).customSanitizer(normalizePhoneNumber),
  body('password').isString().isLength({ min: 8, max: 72 }),
], validate, asyncHandler(postUsers));

router.put('/users/:id', requirePermission('users'), asyncHandler(putUsersById));

router.put('/users/:id/status', requirePermission('users'), [body('status').isIn(['active', 'blocked'])], validate, asyncHandler(putUsersByIdStatus));

router.delete('/users/:id', requirePermission('users'), asyncHandler(deleteUsersById));
}
