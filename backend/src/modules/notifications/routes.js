import express from 'express';
import { authenticate } from '../../middleware.js';
import { asyncHandler } from '../../common/http.js';
import { listNotifications, markAllRead, markRead } from './controller.js';

const router=express.Router();
router.use(authenticate);
router.get('/', asyncHandler(listNotifications));
router.put('/read-all', asyncHandler(markAllRead));
router.put('/:id/read',asyncHandler(markRead));

export default router;
