import { getIntegrationSettings, saveIntegrationSettings } from '../../services/integrationSettings.js';
import { Order, User, AuditLog, Op, SupportRequest } from '../../models.js';
import { sendTelegram } from '../../services/telegram.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { env, sequelize } from '../../config.js';
import { AppError, success } from '../../common/http.js';
import { audit } from '../../common/audit.js';
import { verifyStepUpPassword } from '../../common/stepUp.js';
import { buildDatabaseSnapshot, encryptBackup, decryptBackup, validateBackupPassword } from '../../services/databaseBackup.js';

const backupDir = path.resolve(process.env.BACKUP_DIR || fileURLToPath(new URL('../../../backups', import.meta.url)));
const filePattern = /^hp-backup-\d{8}T\d{6}Z-[0-9a-f-]{36}\.hpbackup$/;
const MAX_BACKUPS = 20;
let running = null, lastJob = null;
const check = async (fn) => {
  const start=performance.now();
  try { await fn(); return { status:'ok', latencyMs:Math.round(performance.now()-start) }; }
  catch { return {status:'unavailable',latencyMs:null}; }
};
async function ensureDir() {
  await fs.mkdir(backupDir,{recursive:true,mode:0o700});
  const st=await fs.lstat(backupDir); if(!st.isDirectory()||st.isSymbolicLink())throw Error('Invalid backup directory');
  const relative=path.relative(await fs.realpath(env.uploadDir),await fs.realpath(backupDir));
  if(!relative || (!relative.startsWith('..'+path.sep) && relative !== '..' && !path.isAbsolute(relative))) throw Error('Backup directory must be outside public uploads');
  await fs.access(backupDir, 6);
}
async function listFiles() {
  await ensureDir();
  const entries=await fs.readdir(backupDir,{withFileTypes:true});
  const files=await Promise.all(entries.filter(e=>e.isFile()&&filePattern.test(e.name)).map(async e=>{
    const st=await fs.lstat(path.join(backupDir,e.name));
    return {name:e.name,size:st.size,createdAt:st.mtime.toISOString()};
  }));
  return files.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
}
export async function getSystemHealth(_req,res) {
  const [database,storage]=await Promise.all([
    check(()=>sequelize.query('SELECT 1 AS ok')),
    check(ensureDir),
  ]);
  return success(res,{backend:{status:'ok',uptimeSeconds:Math.floor(process.uptime()),environment:env.nodeEnv},database,backupStorage:storage,checkedAt:new Date().toISOString(),memoryMb:Math.round(process.memoryUsage().rss/1024/1024)});
}
export async function getBackups(_req,res) {
  const files=await listFiles();
  return success(res,{files,job:running||lastJob,maxBackups:MAX_BACKUPS,persistentConfigured:Boolean(process.env.BACKUP_DIR),maxSnapshotMb:32});
}
export async function createBackup(req,res) {
  await verifyStepUpPassword(req,'SYSTEM_BACKUP_CREATE');
  const passphrase=req.body?.backupPassword;
  validateBackupPassword(passphrase);
  if(running)throw new AppError('Đang có bản sao lưu được tạo.',409);
  const files=await listFiles();
  if(files.length>=MAX_BACKUPS)throw new AppError('Đã đạt giới hạn 20 bản sao lưu. Hãy tải và lưu bản cũ ở nơi an toàn rồi quản lý dung lượng volume.',409);
  if(running)throw new AppError('Đang có bản sao lưu được tạo.',409);
  const job={id:randomUUID(),status:'running',startedAt:new Date().toISOString()};
  running=job;
  const actor={ip:req.ip,user:{id:req.user.id,role:req.user.role,adminPermissions:req.user.adminPermissions}};
  void (async()=>{
    try {
      const snapshot=await buildDatabaseSnapshot();
      const archive=await encryptBackup(snapshot.sql,passphrase);
      const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
      const name='hp-backup-'+stamp+'-'+job.id+'.hpbackup';
      const partial=path.join(backupDir,name+'.tmp');
      try { await fs.writeFile(partial,archive,{flag:'wx',mode:0o600}); await fs.rename(partial,path.join(backupDir,name)); }
      finally { await fs.unlink(partial).catch(()=>{}); }
      lastJob={...job,status:'completed',name,tableCount:snapshot.tableCount,rowCount:snapshot.rowCount,finishedAt:new Date().toISOString()};
      await audit(actor,'SYSTEM_BACKUP_CREATED','Setting',null,{name,tableCount:snapshot.tableCount,rowCount:snapshot.rowCount});
    } catch(error) {
      lastJob={...job,status:'failed',message:error instanceof AppError?error.message:'Không thể tạo bản sao lưu. Kiểm tra database và dung lượng lưu trữ.',finishedAt:new Date().toISOString()};
      await audit(actor,'SYSTEM_BACKUP_FAILED','Setting',null);
    } finally { running=null; }
  })();
  return success(res,job,'Đã bắt đầu sao lưu.',202);
}
export async function downloadBackup(req,res) {
  await verifyStepUpPassword(req,'SYSTEM_BACKUP_DOWNLOAD');
  await ensureDir();
  const name=req.params.filename;
  if(!filePattern.test(name))throw new AppError('Không tìm thấy bản sao lưu.',404);
  const file=path.join(backupDir,name);
  const st=await fs.lstat(file).catch(()=>null);
  if(!st?.isFile()||st.isSymbolicLink())throw new AppError('Không tìm thấy bản sao lưu.',404);
  await audit(req,'SYSTEM_BACKUP_DOWNLOADED','Setting',null,{name});
  res.set('Cache-Control','no-store');
  return res.download(file,name);
}
function integrationConfig(){
  const telegram=Boolean(/^\d+:[\w-]+$/.test(process.env.TELEGRAM_BOT_TOKEN?.trim()||'')&&/^-?\d+$/.test(process.env.TELEGRAM_CHAT_ID?.trim()||''));
  const google=Boolean(/^\S+\.apps\.googleusercontent\.com$/.test(env.googleClientId));
  return {telegram:{configured:telegram},google:{configured:google}};
}
const googleSuccess=['AUTH_GOOGLE_LOGIN','AUTH_GOOGLE_LINK','AUTH_GOOGLE_REGISTER'];
const googleFailed=['AUTH_GOOGLE_FAILED','AUTH_GOOGLE_LINK_FAILED','AUTH_GOOGLE_BLOCKED'];
const telegramActions=['TELEGRAM_SENT','TELEGRAM_FAILED','TELEGRAM_TEST_SENT','TELEGRAM_TEST_FAILED'];
export async function getIntegrations(req,res){
  const config=integrationConfig(),settings=await getIntegrationSettings();
  const since=new Date(Date.now()-86400000);
  const count=actions=>AuditLog.count({where:{action:actions,createdAt:{[Op.gte]:since}}});
  const [sent,failed,pending,linked,login,register,googleErrors,teleLogs,googleLogs,accounts,checks]=await Promise.all([
    count(['TELEGRAM_SENT']),count(['TELEGRAM_FAILED']),Promise.all([Order.count({where:{telegramPending:true}}),SupportRequest.count({where:{telegramPending:true}})]).then(counts=>counts[0]+counts[1]),
    User.count({where:{role:'customer',googleSubject:{[Op.ne]:null}}}),
    count(['AUTH_GOOGLE_LOGIN','AUTH_GOOGLE_LINK']),count(['AUTH_GOOGLE_REGISTER']),count(googleFailed),
    AuditLog.findAll({where:{action:telegramActions},attributes:['id','action','entityType','entityId','createdAt','metadata'],order:[['id','DESC']],limit:50}),
    AuditLog.findAll({where:{action:[...googleSuccess,...googleFailed]},attributes:['id','action','entityId','createdAt','metadata'],order:[['id','DESC']],limit:50}),
    User.findAll({where:{role:'customer',googleSubject:{[Op.ne]:null}},attributes:['id','fullName','email','status','createdAt'],order:[['id','DESC']],limit:30}),
    AuditLog.findAll({where:{action:'SYSTEM_INTEGRATION_TESTED'},attributes:['metadata','createdAt'],order:[['id','DESC']],limit:100})
  ]);
  const failedIds=type=>[...new Set(teleLogs.filter(r=>r.action==='TELEGRAM_FAILED'&&r.entityType===type&&r.metadata?.attempt).map(r=>Number(r.entityId)).filter(Number.isSafeInteger))];
  const pendingByType=async(type,Model)=>{
    const ids=failedIds(type);
    if(!ids.length)return new Map();
    const rows=await Model.findAll({where:{id:ids,telegramPending:true},attributes:['id','telegramAttempts']});
    return new Map(rows.map(row=>[String(row.id),row.telegramAttempts]));
  };
  const [pendingOrders,pendingSupport]=await Promise.all([pendingByType('Order',Order),pendingByType('SupportRequest',SupportRequest)]);
  const logs=rows=>rows.map(r=>({retryable:r.action==='TELEGRAM_FAILED'&&Boolean(r.metadata?.attempt)&&(r.entityType==='Order'?pendingOrders:pendingSupport).get(String(r.entityId))===r.metadata.attempt,id:r.id,action:r.action,entityType:r.entityType,entityId:r.entityId,createdAt:r.createdAt,attempt:r.metadata?.attempt,reference:r.metadata?.reference,statusCode:r.metadata?.statusCode,reason:r.metadata?.reason,event:r.metadata?.event}));
  const lastCheck=provider=>{const row=checks.find(r=>r.metadata?.provider===provider);return row?{...row.metadata,checkedAt:row.createdAt}:null;};
  return success(res,{
    telegram:{...config.telegram,settings:settings.telegram,stats:{sent,failed,pending},logs:logs(teleLogs),lastCheck:lastCheck('telegram')},
    google:{...config.google,settings:settings.google,stats:{linked,login,register,failed:googleErrors},logs:logs(googleLogs),accounts,lastCheck:lastCheck('google'),frontendMatches:typeof req.query.clientId==='string'&&req.query.clientId===env.googleClientId&&config.google.configured}
  });
}
export async function updateIntegration(req,res){
  await verifyStepUpPassword(req,'SYSTEM_INTEGRATION_UPDATE');
  const provider=req.params.provider;
  const config=await saveIntegrationSettings(provider,req.body.settings);
  await audit(req,'SYSTEM_INTEGRATION_UPDATED','Setting',null,{provider,settings:config});
  return success(res,config,'Đã lưu cấu hình tích hợp.');
}
export async function sendIntegrationTest(req,res){
  await verifyStepUpPassword(req,'SYSTEM_TELEGRAM_TEST');
  if(!integrationConfig().telegram.configured)throw new AppError('Telegram chưa được cấu hình.',422);
  let delivery={};
  const sent=await sendTelegram('Hải Premium: thông báo kiểm tra kết nối từ Super Admin.',{onResult:result=>{delivery=result;}});
  await audit(req,sent?'TELEGRAM_TEST_SENT':'TELEGRAM_TEST_FAILED','Setting',null,delivery);
  if(!sent)throw new AppError('Không gửi được tin nhắn thử. Kiểm tra cấu hình và quyền bot.',502);
  return success(res,null,'Đã gửi thông báo thử.');
}
export async function retryTelegramOrder(req,res){
  await verifyStepUpPassword(req,'SYSTEM_TELEGRAM_RETRY');
  const id=Number(req.params.id);
  if(!Number.isSafeInteger(id)||id<1)throw new AppError('Đơn hàng không hợp lệ.',422);
  if(!['Order','SupportRequest'].includes(req.body?.entityType))throw new AppError('Loại thông báo không hợp lệ.',422);
  const support=req.body.entityType==='SupportRequest';
  const Model=support?SupportRequest:Order;
  const entityType=support?'SupportRequest':'Order';
  const order=await Model.findByPk(id,{attributes:['id','telegramPending','telegramAttempts','telegramNextAttemptAt',...(support?[]:['renewalOrderCode'])]});
  if(!order?.telegramPending||!order.telegramAttempts)throw new AppError('Đơn không có thông báo lỗi đang chờ.',409);
  const failure=await AuditLog.findOne({where:{action:'TELEGRAM_FAILED',entityType,entityId:String(id)},order:[['id','DESC']]});
  if(!failure||failure.metadata?.attempt!==order.telegramAttempts)throw new AppError('Thông báo đang được xử lý hoặc chưa có lỗi xác nhận.',409);
  const {telegram}=await getIntegrationSettings();
  if(!integrationConfig().telegram.configured||!telegram[support?'support':order.renewalOrderCode?'renewals':'orders'])throw new AppError('Thông báo chưa được bật hoặc cấu hình.',422);
  const [updated]=await Model.update({telegramNextAttemptAt:new Date()},{where:{id,telegramPending:true,telegramAttempts:order.telegramAttempts,telegramNextAttemptAt:order.telegramNextAttemptAt}});
  if(!updated)throw new AppError('Thông báo đã thay đổi, hãy làm mới.',409);
  await audit(req,'TELEGRAM_RETRY_REQUESTED',entityType,id);
  return success(res,null,'Đã đưa thông báo vào hàng đợi gửi lại.');
}
export async function testIntegration(req,res){
  await verifyStepUpPassword(req,'SYSTEM_INTEGRATION_TEST');
  const provider=req.params.provider;
  const conf=integrationConfig()[provider];
  if(!conf||!['telegram','google'].includes(provider))throw new AppError('Tích hợp không hợp lệ.',404);
  if(!conf.configured)throw new AppError('Chưa cấu hình biến môi trường hợp lệ.',422);
  const details={};
  const result=await check(async()=>{
    if(provider==='google'){
      const response=await fetch('https://www.googleapis.com/oauth2/v3/certs',{signal:AbortSignal.timeout(6000)});
      if(!response.ok||!Array.isArray((await response.json()).keys))throw Error('Google unavailable');
    }else{
      const token=process.env.TELEGRAM_BOT_TOKEN.trim(),chat=process.env.TELEGRAM_CHAT_ID.trim();
      // Read-only checks, no messages are sent to the configured group.
      for(const [method,body] of [['getMe',{}],['getChat',{chat_id:chat}]]){
        const response=await fetch('https://api.telegram.org/bot'+token+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(5000)});
        const payload=await response.json();
        if(!response.ok||!payload.ok)throw Error('Telegram unavailable');
        if(method==='getMe'){details.botName=String(payload.result?.first_name||'').slice(0,120);details.username=String(payload.result?.username||'').slice(0,120);}
        else details.chatName=String(payload.result?.title||payload.result?.first_name||'').slice(0,120);
      }
    }
  });
  await audit(req,'SYSTEM_INTEGRATION_TESTED','Setting',null,{provider,status:result.status,latencyMs:result.latencyMs,...details});
  return success(res,{provider,...result,...details,checkedAt:new Date().toISOString()});
}

export async function deleteBackup(req,res) {
  await verifyStepUpPassword(req,'SYSTEM_BACKUP_DELETE');
  await ensureDir();
  const name=req.params.filename;
  if(!filePattern.test(name))throw new AppError('Không tìm thấy bản sao lưu.',404);
  const target=path.join(backupDir,name);
  const st=await fs.lstat(target).catch(()=>null);
  if(!st?.isFile()||st.isSymbolicLink())throw new AppError('Không tìm thấy bản sao lưu.',404);
  await fs.unlink(target);
  await audit(req,'SYSTEM_BACKUP_DELETED','Setting',null,{name});
  return success(res,null,'Đã xóa bản sao lưu được chọn.');
}

let decrypting = false;
export async function decryptStoredBackup(req,res) {
  await verifyStepUpPassword(req,'SYSTEM_BACKUP_DECRYPT');
  const password=req.body?.backupPassword;
  validateBackupPassword(password);
  const name=req.params.filename;
  if(!filePattern.test(name))throw new AppError('Không tìm thấy bản sao lưu.',404);
  if(decrypting)throw new AppError('Đang giải mã bản sao lưu khác. Vui lòng thử lại.',409);
  decrypting=true;
  try {
    await ensureDir();
    const file=path.join(backupDir,name);
    const stat=await fs.lstat(file).catch(()=>null);
    if(!stat?.isFile()||stat.isSymbolicLink())throw new AppError('Không tìm thấy bản sao lưu.',404);
    if(stat.size>33*1024*1024)throw new AppError('Tệp sao lưu vượt giới hạn giải mã.',413);
    let sql;
    try {
      sql=await decryptBackup(await fs.readFile(file),password);
    } catch {
      await audit(req,'SYSTEM_BACKUP_DECRYPT_FAILED','Setting',null,{name});
      throw new AppError('Sai mật khẩu mã hóa hoặc tệp sao lưu bị hỏng.',422);
    }
    await audit(req,'SYSTEM_BACKUP_DECRYPTED','Setting',null,{name});
    res.set({'Cache-Control':'no-store, private','Pragma':'no-cache','X-Content-Type-Options':'nosniff','Content-Type':'application/octet-stream','Content-Length':String(sql.length)});
    res.attachment(name.replace(/\.hpbackup$/i,'.sql'));
    res.end(sql);
  } finally {decrypting=false;}
}
