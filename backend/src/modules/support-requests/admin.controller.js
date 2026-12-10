import { supportAttachmentInclude } from "../../services/supportAttachments.js";
import { notifySupport } from "../../services/notifications.js";

import { Op } from 'sequelize';
import { sequelize } from "../../config.js";
import { Order, SupportRequest, User } from "../../models.js";

import { AppError, success } from '../../common/http.js';
import { audit } from '../../common/audit.js';

import { optionalPage, pageMeta } from "../admin-shared.js";

export const getSupportRequests = async (req,res)=>{
  const where={};if(req.query.q){const q='%'+String(req.query.q)+'%';where[Op.or]=[{subject:{[Op.like]:q}},{message:{[Op.like]:q}}];}
  const options={where,include:[{model:User,as:'user',attributes:['id','fullName','email']},{model:Order,as:'order',attributes:['id','orderCode']},supportAttachmentInclude],order:[['createdAt','DESC'],['id','DESC']]};
  const page=optionalPage(req.query);
  if(!page)return success(res,await SupportRequest.findAll(options));
  const {rows,count}=await SupportRequest.findAndCountAll({...options,distinct:true,limit:page.limit,offset:page.offset});return success(res,rows,'Đã tải yêu cầu hỗ trợ.',200,pageMeta(page,count));
};

export const putSupportRequestsById = async (req, res) => {
  const request = await sequelize.transaction(async transaction => {
    const current = await SupportRequest.findByPk(req.params.id,{transaction,lock:transaction.LOCK.UPDATE});
    if (!current) throw new AppError('Không tìm thấy yêu cầu hỗ trợ.',404);
    const priorStatus=current.status,priorReply=current.adminReply;
    if (req.body.status !== undefined) {
      if (!['open','in_progress','resolved','closed'].includes(req.body.status)) throw new AppError('Trạng thái hỗ trợ không hợp lệ.',422);
      current.status=req.body.status;
    }
    if(req.body.adminReply!==undefined){if(typeof req.body.adminReply!=='string'||req.body.adminReply.length>10000)throw new AppError('Phản hồi không hợp lệ.',422);current.adminReply=req.body.adminReply;}
    await current.save({transaction});
    if(priorStatus!==current.status||priorReply!==current.adminReply)await notifySupport(current,transaction);
    return current;
  });
  await audit(req, 'SUPPORT_REQUEST_UPDATED', 'SupportRequest', request.id);
  return success(res, request, 'Đã cập nhật yêu cầu hỗ trợ.');
};
