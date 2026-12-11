import { imageUpload, verifyImage } from '../../middleware.js';
import { AppError, success } from '../../common/http.js';
import { audit } from '../../common/audit.js';
import { asyncHandler } from '../../common/http.js';
import { requirePermission } from '../../common/permissions.js';

import { getSettings, putSettings } from "./admin.controller.js";

export default function registerRoutes(router) {
router.get('/settings', requirePermission('settings'), asyncHandler(getSettings));

router.post('/settings/image', requirePermission('settings'), imageUpload('website').single('image'), verifyImage, asyncHandler(async(req,res)=>{
  if(!req.file)throw new AppError('Vui lòng chọn ảnh.',422);
  const url='/uploads/website/'+req.file.filename;
  await audit(req,'SETTINGS_IMAGE_UPLOADED','Setting',null,{url});
  return success(res,{url},'Đã tải ảnh.',201);
}));
router.put('/settings', requirePermission('settings'), asyncHandler(putSettings));
}
