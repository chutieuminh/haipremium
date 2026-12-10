import { body, param } from 'express-validator';

import { validate } from "../../middleware.js";
import { asyncHandler } from '../../common/http.js';

import { supportUpload } from "../../services/supportAttachments.js";

import { handleGetSupportRequests, handlePostSupportRequests, handleGetSupportRequestsByIdAttachmentsByAttachmentId, handlePatchSupportRequestsByIdClose } from "./user.controller.js";

export default function registerRoutes(router) {
router.get('/support-requests', asyncHandler(handleGetSupportRequests));

router.post('/support-requests', supportUpload, [
  body('subject').trim().isLength({ min: 3, max: 190 }).withMessage('Tiêu đề không hợp lệ.'),
  body('message').trim().isLength({ min: 10, max: 5000 }).withMessage('Nội dung phải có ít nhất 10 ký tự.'),
  body('orderId').optional({ checkFalsy: true }).isInt({ min: 1 }),
], validate, asyncHandler(handlePostSupportRequests));

router.get('/support-requests/:id/attachments/:attachmentId', [param('id').isInt({min:1,max:4294967295}),param('attachmentId').isInt({min:1,max:4294967295})], validate, asyncHandler(handleGetSupportRequestsByIdAttachmentsByAttachmentId));

router.patch('/support-requests/:id/close', [
  param('id').isInt({ min: 1 }).withMessage('Mã yêu cầu không hợp lệ.'),
], validate, asyncHandler(handlePatchSupportRequestsByIdClose));
}
