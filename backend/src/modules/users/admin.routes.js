import { body } from 'express-validator';

import { validate } from "../../middleware.js";
import { asyncHandler } from '../../common/http.js';

import { getUsers, postUsers, putUsersById, putUsersByIdStatus, deleteUsersById } from "./admin.controller.js";

export default function registerRoutes(router) {
router.get('/users', asyncHandler(getUsers));

router.post('/users', [
  body('fullName').trim().isLength({ min: 2, max: 120 }),
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 8, max: 72 }),
], validate, asyncHandler(postUsers));

router.put('/users/:id', asyncHandler(putUsersById));

router.put('/users/:id/status', [body('status').isIn(['active', 'blocked'])], validate, asyncHandler(putUsersByIdStatus));

router.delete('/users/:id', asyncHandler(deleteUsersById));
}
