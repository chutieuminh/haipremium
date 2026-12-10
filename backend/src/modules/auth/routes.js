import express from 'express';
import { body } from 'express-validator';
import { authenticate, validate } from '../../middleware.js';
import { asyncHandler } from '../../common/http.js';
import { register, login, refreshSession, logout, getCurrentUser, updateProfile, changePassword } from './controller.js';

const router = express.Router();

router.post('/register', [
  body('fullName').trim().isLength({ min: 2, max: 120 }).withMessage('Họ tên phải có ít nhất 2 ký tự.'),
  body('email').isEmail().normalizeEmail().withMessage('Email không hợp lệ.'),
  body('phone').optional({ checkFalsy: true }).trim().isLength({ min: 8, max: 30 }).withMessage('Số điện thoại không hợp lệ.'),
  body('password').isString().isLength({ min: 8, max: 72 }).withMessage('Mật khẩu phải có ít nhất 8 ký tự.'),
], validate, asyncHandler(register));

router.post('/login', [
  body('email').isEmail().normalizeEmail().withMessage('Email không hợp lệ.'),
  body('password').isString().notEmpty().withMessage('Vui lòng nhập mật khẩu.'),
], validate, asyncHandler(login));

router.post('/refresh', asyncHandler(refreshSession));

router.post('/logout', asyncHandler(logout));

router.get('/me', authenticate, asyncHandler(getCurrentUser));

router.put('/profile', authenticate, [
  body('fullName').optional().trim().isLength({ min: 2, max: 120 }).withMessage('Họ tên không hợp lệ.'),
  body('phone').optional({ checkFalsy: true }).trim().isLength({ min: 8, max: 30 }).withMessage('Số điện thoại không hợp lệ.'),
], validate, asyncHandler(updateProfile));

router.put('/change-password', authenticate, [
  body('currentPassword').isString().notEmpty().withMessage('Vui lòng nhập mật khẩu hiện tại.'),
  body('newPassword').isString().isLength({ min: 8, max: 72 }).withMessage('Mật khẩu mới phải có ít nhất 8 ký tự.'),
], validate, asyncHandler(changePassword));

export default router;
