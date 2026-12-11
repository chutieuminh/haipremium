import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env, sequelize } from '../../config.js';
import { Op, Setting, User, RefreshToken } from '../../models.js';
import { AppError, success } from '../../common/http.js';
import { encryptSecret, decryptSecret } from '../../common/encryption.js';
import { audit } from '../../common/audit.js';
import { isWithinBcryptLimit } from '../../services/validation.js';

const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function encodeBase32(buffer){
  let value=0,bits=0,out='';
  for(const byte of buffer){value=(value<<8)|byte;bits+=8;while(bits>=5){out+=alphabet[(value>>>(bits-=5))&31];}}
  if(bits)out+=alphabet[(value<<(5-bits))&31];return out;
}
function decodeBase32(value){
  let buffer=0,bits=0,out=[];
  for(const char of value){const digit=alphabet.indexOf(char);if(digit<0)throw Error('Invalid TOTP secret');buffer=(buffer<<5)|digit;bits+=5;if(bits>=8)out.push((buffer>>>(bits-=8))&255);}
  return Buffer.from(out);
}
export function totpAt(secret,step){
  const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(step));
  const digest=crypto.createHmac('sha1',decodeBase32(secret)).update(counter).digest(), offset=digest.at(-1)&15;
  return String((digest.readUInt32BE(offset)&0x7fffffff)%1000000).padStart(6,'0');
}
const equal=(a,b)=>a.length===b.length&&crypto.timingSafeEqual(Buffer.from(a),Buffer.from(b));
const hashCode=code=>crypto.createHash('sha256').update(code.toUpperCase()).digest('hex');
export function matchingStep(secret,code,last=-1,now=Date.now()){
  if(typeof code!=='string'||!/^\d{6}$/.test(code))return null;
  const step=Math.floor(now/30000);
  for(const candidate of [step,step-1,step+1])if(candidate>last&&equal(totpAt(secret,candidate),code))return candidate;
  return null;
}
const keyFor=id=>'admin_totp_'+id;
const pendingKey=id=>'admin_totp_pending_'+id;
const parseRecord=row=>JSON.parse(row.value);
export async function consumeAdminOtp(userId, raw, transaction){
  const row=await Setting.findOne({where:{key:keyFor(userId)},transaction,lock:transaction.LOCK.UPDATE});
  if(!row)return 'ok';
  if(typeof raw!=='string'||!raw.trim())return 'required';
  const data=parseRecord(row),now=Date.now();
  if(data.lockUntil>now)return 'locked';
  const code=raw.trim().toUpperCase();
  let accepted=false;
  const step=matchingStep(decryptSecret(data.secret),code,data.lastStep??-1,now);
  if(step!==null){data.lastStep=step;accepted=true;}
  else if(/^[A-F0-9]{24}$/.test(code)){
    const hash=hashCode(code);const index=(data.recovery||[]).findIndex(h=>equal(h,hash));
    if(index>=0){data.recovery.splice(index,1);accepted=true;}
  }
  if(accepted){data.failures=0;data.lockUntil=0;}
  else{data.failures=(data.failures||0)+1;if(data.failures>=5){data.lockUntil=now+15*60*1000;data.failures=0;}}
  row.value=JSON.stringify(data);await row.save({transaction});
  return accepted?'ok':'invalid';
}
export function otpError(result){
  return new AppError(result==='locked'?'Quá nhiều mã xác thực sai. Thử lại sau 15 phút.':result==='required'?'Nhập mã xác thực hai lớp hoặc mã khôi phục.':'Mã xác thực không đúng hoặc đã được dùng.',result==='locked'?429:422,[{field:'otpCode',message:result==='required'?'Nhập mã xác thực hai lớp.':result==='locked'?'Thử lại sau 15 phút.':'Mã xác thực không đúng hoặc đã được dùng.'}]);
}
async function ownPassword(req){
  const pass=req.body?.password;
  if(!isWithinBcryptLimit(pass)||!await bcrypt.compare(pass,req.user.passwordHash))throw new AppError('Mật khẩu hiện tại không đúng.',422);
}
async function lockedUser(req,transaction){
  const user=await User.findByPk(req.user.id,{transaction,lock:transaction.LOCK.UPDATE});
  if(!user||user.status!=='active'||user.role!=='admin'||user.passwordHash!==req.user.passwordHash)throw new AppError('Tài khoản đã thay đổi. Đăng nhập lại.',403);
  return user;
}
export async function getAdminTotp(req,res){
  const row=await Setting.findOne({where:{key:keyFor(req.user.id)}});
  return success(res,{enabled:Boolean(row),recoveryRemaining:row?(parseRecord(row).recovery||[]).length:0,available:Boolean(env.inventoryKey)});
}
export async function setupAdminTotp(req,res){
  await ownPassword(req);
  if(!env.inventoryKey)throw new AppError('Chưa cấu hình khóa mã hóa máy chủ.',503);
  const secret=encodeBase32(crypto.randomBytes(20)), encrypted=encryptSecret(secret);
  await sequelize.transaction(async transaction=>{
    await lockedUser(req,transaction);
    if(await Setting.findOne({where:{key:keyFor(req.user.id)},transaction,lock:transaction.LOCK.UPDATE}))throw new AppError('Xác thực hai lớp đã được bật.',409);
    await Setting.upsert({key:pendingKey(req.user.id),type:'secret',value:JSON.stringify({secret:encrypted,session:String(req.authSessionId),expiresAt:Date.now()+10*60*1000})},{transaction});
  });
  res.set('Cache-Control','no-store');
  return success(res,{secret,expiresIn:600});
}
export async function enableAdminTotp(req,res){
  await ownPassword(req);
  const result=await sequelize.transaction(async transaction=>{
    await lockedUser(req,transaction);
    if(await Setting.findOne({where:{key:keyFor(req.user.id)},transaction,lock:transaction.LOCK.UPDATE}))throw new AppError('Xác thực hai lớp đã được bật.',409);
    const row=await Setting.findOne({where:{key:pendingKey(req.user.id)},transaction,lock:transaction.LOCK.UPDATE});
    const pending=row&&parseRecord(row);
    if(!pending||pending.session!==String(req.authSessionId)||pending.expiresAt<Date.now())throw new AppError('Phiên thiết lập hết hạn. Vui lòng tạo lại.',422);
    const step=matchingStep(decryptSecret(pending.secret),req.body.otpCode);
    if(step===null)throw otpError('invalid');
    const recovery=Array.from({length:8},()=>crypto.randomBytes(12).toString('hex').toUpperCase());
    await Setting.create({key:keyFor(req.user.id),type:'secret',value:JSON.stringify({secret:pending.secret,lastStep:step,recovery:recovery.map(hashCode),failures:0,lockUntil:0})},{transaction});
    await row.destroy({transaction});
    await RefreshToken.update({revokedAt:new Date()},{where:{userId:req.user.id,id:{[Op.ne]:req.authSessionId},revokedAt:null},transaction});
    return recovery;
  });
  await audit(req,'ADMIN_2FA_ENABLED','User',req.user.id);
  return success(res,{recoveryCodes:result,reloginRequired:false},'Đã bật xác thực hai lớp.');
}
export async function disableAdminTotp(req,res){
  await ownPassword(req);
  const result=await sequelize.transaction(async transaction=>{
    await lockedUser(req,transaction);
    const row=await Setting.findOne({where:{key:keyFor(req.user.id)},transaction,lock:transaction.LOCK.UPDATE});
    if(!row)throw new AppError('Xác thực hai lớp chưa được bật.',409);
    const outcome=await consumeAdminOtp(req.user.id,req.body.otpCode,transaction);
    if(outcome!=='ok')return outcome;
    await row.destroy({transaction});
    await RefreshToken.update({revokedAt:new Date()},{where:{userId:req.user.id,id:{[Op.ne]:req.authSessionId},revokedAt:null},transaction});
    return 'ok';
  });
  if(result!=='ok')throw otpError(result);
  await audit(req,'ADMIN_2FA_DISABLED','User',req.user.id);
  return success(res,{reloginRequired:false},'Đã tắt xác thực hai lớp.');
}
