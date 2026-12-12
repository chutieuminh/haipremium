import express from 'express';
import rateLimit from 'express-rate-limit';
import { body } from 'express-validator';
import { env } from '../../config.js';
import { authenticate, validate } from '../../middleware.js';
import { asyncHandler } from '../../common/http.js';
import {
  isValidPhoneNumber,
  isWithinBcryptLimit,
  normalizeEmailAddress,
  normalizePhoneNumber,
} from '../../services/validation.js';
import { register, login, loginGoogle, refreshSession, logout, getCurrentUser, updateProfile, changePassword } from './controller.js';
import { requestPasswordReset, resetPassword } from './passwordReset.controller.js';

const router = express.Router();

const createAuthLimiter = ({ windowMs, prodLimit, devLimit, skipSuccessfulRequests = false, message }) =>
  rateLimit({
    windowMs,
    limit: env.nodeEnv === 'production' ? prodLimit : devLimit,
    skipSuccessfulRequests,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: message || 'Bạn thao tác quá nhiều lần. Vui lòng thử lại sau.',
      errors: [],
    },
  });

const registerLimiter = createAuthLimiter({
  windowMs: 60 * 60 * 1000,
  prodLimit: 10,
  devLimit: 100,
  message: 'Bạn đã đăng ký quá nhiều lần. Vui lòng thử lại sau ít phút.',
});

const loginLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  prodLimit: 10,
  devLimit: 100,
  skipSuccessfulRequests: true,
  message: 'Đăng nhập thất bại quá nhiều lần. Vui lòng thử lại sau 15 phút.',
});

const googleAuthLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  prodLimit: 30,
  devLimit: 200,
  message: 'Bạn thao tác đăng nhập Google quá nhiều lần. Vui lòng thử lại sau ít phút.',
});

const passwordLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  prodLimit: 10,
  devLimit: 100,
  message: 'Bạn đã thử đổi mật khẩu quá nhiều lần. Vui lòng thử lại sau 15 phút.',
});

const passwordResetRequestLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  prodLimit: 5,
  devLimit: 20,
  message: 'Bạn đã yêu cầu đặt lại mật khẩu quá nhiều lần. Vui lòng thử lại sau.',
});

const passwordResetConfirmLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  prodLimit: 10,
  devLimit: 30,
  message: 'Bạn đã thử đặt lại mật khẩu quá nhiều lần. Vui lòng thử lại sau.',
});

const sessionLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  prodLimit: 120,
  devLimit: 500,
});

router.post('/register', registerLimiter, [
  body('fullName')
    .isString().withMessage('Họ tên không hợp lệ.')
    .trim()
    .isLength({ min: 2, max: 120 }).withMessage('Họ tên phải có từ 2 đến 120 ký tự.'),
  body('email')
    .isString().withMessage('Email không hợp lệ.')
    .trim()
    .isLength({ max: 190 }).withMessage('Email không được vượt quá 190 ký tự.')
    .isEmail().withMessage('Email không hợp lệ.')
    .customSanitizer(normalizeEmailAddress),
  body('phone')
    .isString().withMessage('Vui lòng nhập số điện thoại.')
    .trim()
    .notEmpty().withMessage('Vui lòng nhập số điện thoại.')
    .custom((value) => isValidPhoneNumber(value)).withMessage('Số điện thoại không hợp lệ (cần 8–15 chữ số).')
    .customSanitizer(normalizePhoneNumber),
  body('password')
    .isString().withMessage('Vui lòng nhập mật khẩu.')
    .isLength({ min: 8 }).withMessage('Mật khẩu phải có ít nhất 8 ký tự.')
    .custom((value) => isWithinBcryptLimit(value)).withMessage('Mật khẩu vượt quá giới hạn 72 byte.'),
  body('confirmPassword')
    .optional()
    .isString().withMessage('Mật khẩu nhập lại không hợp lệ.')
    .custom((value, { req }) => value === req.body.password).withMessage('Mật khẩu nhập lại không khớp.'),
], validate, asyncHandler(register));

router.post('/login', loginLimiter, [
  body('email')
    .isString().withMessage('Email không hợp lệ.')
    .trim()
    .isLength({ max: 190 }).withMessage('Email không hợp lệ.')
    .isEmail().withMessage('Email không hợp lệ.')
    .customSanitizer(normalizeEmailAddress),
  body('password')
    .isString().withMessage('Vui lòng nhập mật khẩu.')
    .notEmpty().withMessage('Vui lòng nhập mật khẩu.'),
], validate, asyncHandler(login));

router.post('/google', googleAuthLimiter, loginLimiter, asyncHandler(loginGoogle));

router.post('/password-reset/request', passwordResetRequestLimiter, [
  body('email').isString().withMessage('Email không hợp lệ.').trim().isLength({ max: 190 }).isEmail().withMessage('Email không hợp lệ.').customSanitizer(normalizeEmailAddress),
], validate, asyncHandler(requestPasswordReset));

router.post('/password-reset/confirm', passwordResetConfirmLimiter, [
  body('token').isString().withMessage('Liên kết đặt lại mật khẩu không hợp lệ.').isLength({ min: 32, max: 128 }),
  body('newPassword').isString().withMessage('Vui lòng nhập mật khẩu mới.').isLength({ min: 8 }).withMessage('Mật khẩu phải có ít nhất 8 ký tự.').custom((value) => isWithinBcryptLimit(value)).withMessage('Mật khẩu vượt quá giới hạn 72 byte.'),
  body('confirmPassword').isString().withMessage('Vui lòng xác nhận mật khẩu mới.').custom((value, { req }) => value === req.body.newPassword).withMessage('Mật khẩu nhập lại không khớp.'),
], validate, asyncHandler(resetPassword));

router.post('/refresh', sessionLimiter, asyncHandler(refreshSession));

router.post('/logout', sessionLimiter, asyncHandler(logout));

router.get('/me', sessionLimiter, authenticate, asyncHandler(getCurrentUser));

router.put('/profile', sessionLimiter, authenticate, [
  body('fullName')
    .optional()
    .isString().withMessage('Họ tên không hợp lệ.')
    .trim()
    .isLength({ min: 2, max: 120 }).withMessage('Họ tên phải có từ 2 đến 120 ký tự.'),
  body('phone')
    .optional({ values: 'falsy' })
    .isString().withMessage('Số điện thoại không hợp lệ.')
    .trim()
    .custom((value) => isValidPhoneNumber(value)).withMessage('Số điện thoại không hợp lệ (cần 8–15 chữ số).')
    .customSanitizer(normalizePhoneNumber),
], validate, asyncHandler(updateProfile));

router.put('/change-password', passwordLimiter, authenticate, [
  body('currentPassword')
    .if((_value, { req }) => !req.body?.googleCredential)
    .isString().withMessage('Vui lòng nhập mật khẩu hiện tại.')
    .notEmpty().withMessage('Vui lòng nhập mật khẩu hiện tại.'),
  body('googleCredential')
    .optional()
    .isString().withMessage('Xác thực Google không hợp lệ.')
    .notEmpty().withMessage('Xác thực Google không hợp lệ.'),
  body('newPassword')
    .isString().withMessage('Vui lòng nhập mật khẩu mới.')
    .isLength({ min: 8 }).withMessage('Mật khẩu mới phải có ít nhất 8 ký tự.')
    .custom((value) => isWithinBcryptLimit(value)).withMessage('Mật khẩu mới vượt quá giới hạn 72 byte.'),
  body('confirmPassword')
    .optional()
    .isString().withMessage('Mật khẩu xác nhận không hợp lệ.')
    .custom((value, { req }) => value === req.body.newPassword).withMessage('Mật khẩu mới nhập lại không khớp.'),
], validate, asyncHandler(changePassword));

export default router;
