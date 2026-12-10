import express from 'express';
import { Notification } from '../models.js';
import { authenticate } from '../middleware.js';
import { AppError, asyncHandler, success } from '../utils.js';
import {pageParams} from '../services/validation.js';
const router=express.Router();
router.use(authenticate);
router.get('/', asyncHandler(async(req,res)=>{
  const {page,limit,offset}=pageParams(req.query,20);
  const where={userId:req.user.id};
  if(req.query.unread==='true')where.isRead=false;
  const [{rows,count},unread]=await Promise.all([
    Notification.findAndCountAll({where,order:[['createdAt','DESC'],['id','DESC']],limit,offset,attributes:['id','type','title','message','link','isRead','readAt','createdAt']}),
    Notification.count({where:{userId:req.user.id,isRead:false}}),
  ]);
  res.set('Cache-Control','no-store');
  return success(res,rows,'',200,{page,limit,totalItems:count,totalPages:Math.max(1,Math.ceil(count/limit)),unread});
}));
router.put('/read-all', asyncHandler(async(req,res)=>{
  await Notification.update({isRead:true,readAt:new Date()},{where:{userId:req.user.id,isRead:false}});
  return success(res,null,'Đã đọc tất cả thông báo.');
}));
router.put('/:id/read',asyncHandler(async(req,res)=>{
  if(!/^\d+$/.test(req.params.id)||Number(req.params.id)>4294967295||Number(req.params.id)<1)throw new AppError('Thông báo không hợp lệ.',422);
  const where={id:req.params.id,userId:req.user.id};
  const [changed]=await Notification.update({isRead:true,readAt:new Date()},{where:{...where,isRead:false}});
  if(!changed && !(await Notification.findOne({where,attributes:['id']})))throw new AppError('Không tìm thấy thông báo.',404);
  return success(res,null,'Đã đọc thông báo.');
}));
export default router;
