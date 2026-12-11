import { getIntegrationSettings } from '../../services/integrationSettings.js';
import { sequelize } from "../../config.js";
import { Order, SupportRequest, SupportAttachment } from "../../models.js";

import { hasAdminPermission } from '../../common/permissions.js';
import { AppError, success } from '../../common/http.js';

import { pageParams } from "../../services/validation.js";

import { supportAttachmentInclude, attachmentMetadata } from "../../services/supportAttachments.js";

export const handleGetSupportRequests = async (req,res)=>{
  const opts={attributes:{exclude:['telegramPending','telegramNextAttemptAt','telegramAttempts']},where:{userId:req.user.id},include:[supportAttachmentInclude],order:[['createdAt','DESC'],['id','DESC']]};
  if(req.query.page===undefined && req.query.limit===undefined)return success(res,await SupportRequest.findAll(opts));
  const page=pageParams(req.query);const {rows,count}=await SupportRequest.findAndCountAll({...opts,limit:page.limit,offset:page.offset});
  return success(res,rows,'Đã tải hỗ trợ.',200,{page:page.page,limit:page.limit,totalItems:count,totalPages:Math.max(1,Math.ceil(count/page.limit))});
};

export const handlePostSupportRequests = async (req, res) => {
  if (req.body.orderId) {
    const order = await Order.findOne({ where: { id: req.body.orderId, userId: req.user.id } });
    if (!order) throw new AppError('Đơn hàng không thuộc tài khoản của bạn.', 403);
  }
  const {telegram}=await getIntegrationSettings();
  const request = await sequelize.transaction(async transaction=>{
    const created=await SupportRequest.create({ userId: req.user.id, orderId: req.body.orderId || null, subject: req.body.subject, message: req.body.message, telegramPending:telegram.support,telegramNextAttemptAt:telegram.support?new Date():null },{transaction});
    const attachments=[];
    for(const file of req.files||[]){const saved=await SupportAttachment.create({requestId:created.id,mimeType:file.mimetype,byteSize:file.size,content:file.buffer},{transaction});attachments.push(attachmentMetadata(saved));}
    const {telegramPending,telegramNextAttemptAt,telegramAttempts,...record}=created.get({plain:true});
    return {...record,attachments};
  });
  return success(res, request, 'Đã gửi yêu cầu hỗ trợ.', 201);
};

export const handleGetSupportRequestsByIdAttachmentsByAttachmentId = async(req,res)=>{
  const where={id:req.params.id};if(!hasAdminPermission(req.user,'support'))where.userId=req.user.id;
  const request=await SupportRequest.findOne({where,attributes:['id']});
  if(!request)throw new AppError('Không tìm thấy ảnh.',404);
  const image=await SupportAttachment.findOne({where:{id:req.params.attachmentId,requestId:request.id}});
  if(!image||!['image/jpeg','image/png','image/webp'].includes(image.mimeType))throw new AppError('Không tìm thấy ảnh.',404);
  res.set({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Type':image.mimeType,'Content-Disposition':'inline'});
  return res.send(image.content);
};

export const handlePatchSupportRequestsByIdClose = async (req, res) => {
  const request = await SupportRequest.findOne({ attributes:{exclude:['telegramPending','telegramNextAttemptAt','telegramAttempts']},where: { id: req.params.id, userId: req.user.id } });
  if (!request) throw new AppError('Không tìm thấy yêu cầu hỗ trợ.', 404);
  if (request.status !== 'closed') {
    request.status = 'closed';
    await request.save();
  }
  return success(res, request, 'Đã đóng yêu cầu hỗ trợ.');
};
