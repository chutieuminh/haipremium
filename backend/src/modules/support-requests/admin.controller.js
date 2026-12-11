import { supportAttachmentInclude } from "../../services/supportAttachments.js";
import { notifySupport } from "../../services/notifications.js";

import { Op, literal } from 'sequelize';
import { sequelize } from "../../config.js";
import { Order, OrderItem, SupportRequest, User } from "../../models.js";

import { AppError, success } from '../../common/http.js';
import { audit, buildFieldChanges, toPlainAuditRecord } from '../../common/audit.js';

import { escapeLike } from "../../services/validation.js";
import { optionalPage, pageMeta } from "../admin-shared.js";

export const getSupportRequests = async (req,res)=>{
  const where={};
  const states={open:['open','in_progress'],in_progress:['in_progress'],resolved:['resolved'],closed:['closed']};
  if(Object.hasOwn(states,req.query.status)) where.status={[Op.in]:states[req.query.status]};
  if(req.query.q){
    const q='%'+escapeLike(req.query.q)+'%';
    where[Op.or]=[
      {subject:{[Op.like]:q}},
      {message:{[Op.like]:q}},
      {'$user.fullName$':{[Op.like]:q}},
      {'$user.email$':{[Op.like]:q}},
      {'$order.orderCode$':{[Op.like]:q}},
    ];
  }
  const options={where,include:[{model:User,as:'user',attributes:['id','fullName','email']},{model:Order,as:'order',attributes:['id','orderCode','orderStatus'],include:[{model:OrderItem,as:'items',separate:true,attributes:['id','productName','packageName','warrantyModeSnapshot','warrantyExpiresAt','expiresAt']}]},supportAttachmentInclude],order:[...(req.query.sort==='pending_first'?[[literal("CASE WHEN SupportRequest.status IN ('open','in_progress') THEN 0 ELSE 1 END"),'ASC']]:[]),['createdAt',req.query.sort==='oldest'?'ASC':'DESC'],['id','DESC']]};
  const page=optionalPage(req.query);
  if(!page)return success(res,await SupportRequest.findAll(options));
  const {rows,count}=await SupportRequest.findAndCountAll({...options,distinct:true,limit:page.limit,offset:page.offset});
  const meta=pageMeta(page,count);
  if(req.query.summary==='true'){
    const [all,open,resolved,closed,withImages]=await Promise.all([
      SupportRequest.count(),SupportRequest.count({where:{status:{[Op.in]:states.open}}}),
      SupportRequest.count({where:{status:'resolved'}}),SupportRequest.count({where:{status:'closed'}}),
      SupportRequest.count({where:literal('EXISTS (SELECT 1 FROM support_attachments a WHERE a.requestId = SupportRequest.id)')})
    ]);
    meta.summary={all,open,resolved,closed,withImages};
  }
  return success(res,rows,'Đã tải yêu cầu hỗ trợ.',200,meta);
};

export const putSupportRequestsById = async (req, res) => {
  const { request, changes } = await sequelize.transaction(async transaction => {
    const current = await SupportRequest.findByPk(req.params.id,{transaction,lock:transaction.LOCK.UPDATE});
    if (!current) throw new AppError('Không tìm thấy yêu cầu hỗ trợ.',404);
    const before = toPlainAuditRecord(current);
    const priorStatus=current.status,priorReply=current.adminReply || '';
    if (req.body.status !== undefined) {
      if (!['open','in_progress','resolved','closed'].includes(req.body.status)) throw new AppError('Trạng thái hỗ trợ không hợp lệ.',422);
      current.status=req.body.status;
    }
    if(req.body.adminReply!==undefined){
      if(req.body.adminReply!==null && (typeof req.body.adminReply!=='string'||req.body.adminReply.length>10000)) throw new AppError('Phản hồi không hợp lệ.',422);
      current.adminReply=req.body.adminReply ? req.body.adminReply.trim() : null;
    }
    await current.save({transaction});
    if(priorStatus!==current.status||priorReply!==(current.adminReply || ''))await notifySupport(current,transaction);
    return {
      request: current,
      changes: buildFieldChanges(before, current, ['status', 'adminReply']),
    };
  });
  await audit(req, 'SUPPORT_REQUEST_UPDATED', 'SupportRequest', request.id, {
    targetLabel: request.subject || `Phiếu #${request.id}`,
    changes,
  });
  return success(res, request, 'Đã cập nhật yêu cầu hỗ trợ.');
};
