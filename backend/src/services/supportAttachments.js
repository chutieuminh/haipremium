import multer from 'multer';
import { sequelize } from '../config.js';
import { SupportAttachment } from '../models.js';
import { AppError } from '../common/http.js';
import { validateImageBuffer } from './imageValidation.js';
export const SUPPORT_MAX_FILES=3;
export const SUPPORT_MAX_SIZE=5*1024*1024;
const mimeTypes=new Set(['image/jpeg','image/png','image/webp']);
export const supportAttachmentDDL=`CREATE TABLE IF NOT EXISTS \`support_attachments\` (
  \`id\` int unsigned NOT NULL AUTO_INCREMENT,
  \`requestId\` int unsigned NOT NULL,
  \`mimeType\` varchar(30) NOT NULL,
  \`byteSize\` int unsigned NOT NULL,
  \`content\` mediumblob NOT NULL,
  \`createdAt\` datetime NOT NULL,
  PRIMARY KEY (\`id\`),
  KEY \`support_attachments_request\` (\`requestId\`),
  CONSTRAINT \`support_attachments_request_fk\` FOREIGN KEY (\`requestId\`) REFERENCES \`support_requests\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;
export async function ensureSupportAttachmentTable(){
  try{await sequelize.query('SELECT 1 FROM support_attachments LIMIT 0');}catch(error){if((error.original?.code||error.parent?.code)!=='ER_NO_SUCH_TABLE')throw error;await sequelize.query(supportAttachmentDDL);}
}
export const supportAttachmentInclude={model:SupportAttachment,as:'attachments',separate:true,attributes:['id','mimeType','byteSize','createdAt'],order:[['id','ASC']]};
const uploader=multer({storage:multer.memoryStorage(),limits:{fileSize:SUPPORT_MAX_SIZE,files:SUPPORT_MAX_FILES,fields:3,fieldSize:6000,parts:7},fileFilter:(_req,file,cb)=>mimeTypes.has(file.mimetype)?cb(null,true):cb(new AppError('Chỉ chấp nhận ảnh JPG, PNG hoặc WebP.',422))}).array('images',SUPPORT_MAX_FILES);
export function supportUpload(req,res,next){
  if(!req.is('multipart/form-data'))return next();
  uploader(req,res,error=>{
    if(error){if(error.code==='LIMIT_FILE_SIZE')return next(new AppError('Mỗi ảnh không được vượt quá 5 MB.',422));if(error instanceof multer.MulterError)return next(new AppError('Tối đa 3 ảnh và thông tin yêu cầu hợp lệ.',422));return next(error);}
    try{for(const file of req.files||[]){if(!validateImageBuffer(file.buffer,file.mimetype))throw new AppError('Ảnh không hợp lệ hoặc bị hỏng.',422);}for(const key of ['subject','message'])if(typeof req.body[key]==='string')req.body[key]=req.body[key].replaceAll('<','&lt;').replaceAll('>','&gt;').replace(/javascript:/gi,'');next();}catch(err){next(err);}
  });
}
export const attachmentMetadata=record=>({id:record.id,mimeType:record.mimeType,byteSize:record.byteSize,createdAt:record.createdAt});
