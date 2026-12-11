import { Op, col, where as sqlWhere, literal } from 'sequelize';
import { sequelize } from "../../config.js";
import { Coupon } from "../../models.js";

import { AppError, success } from '../../common/http.js';
import { audit, buildFieldChanges, pickAuditSnapshot, toPlainAuditRecord } from '../../common/audit.js';

import { validateCouponFields } from "../../services/coupons.js";

import { escapeLike, pick } from "../../services/validation.js";
import { optionalPage, pageMeta } from "../admin-shared.js";

export const getCoupons = async (req,res)=>{
  const where={};if(req.query.q){const q='%'+escapeLike(req.query.q)+'%';where[Op.or]=[{code:{[Op.like]:q}},{description:{[Op.like]:q}}];}
  const now=new Date();
  const available={isActive:true,[Op.and]:[
    {[Op.or]:[{startDate:null},{startDate:{[Op.lte]:now}}]},
    {[Op.or]:[{endDate:null},{endDate:{[Op.gte]:now}}]},
    {[Op.or]:[{usageLimit:null},{usageLimit:0},sqlWhere(col('usedCount'),Op.lt,col('usageLimit'))]}
  ]};
  if(req.query.status==='active')where[Op.and]=[available];
  if(req.query.status==='inactive')where[Op.not]=available;
  if(req.query.status==='percentage')where.discountType='PERCENTAGE';
  const sorts={value_desc:[['discountValue','DESC']],code:[['code','ASC']],expiring:[[literal('endDate IS NULL'),'ASC'],['endDate','ASC']],newest:[['id','DESC']]};
  const opts={where,order:[...(Object.hasOwn(sorts,req.query.sort)?sorts[req.query.sort]:sorts.newest),['id','DESC']]};const page=optionalPage(req.query);
  if(!page)return success(res,await Coupon.findAll(opts));
  const {rows,count}=await Coupon.findAndCountAll({...opts,limit:page.limit,offset:page.offset});
  const meta=pageMeta(page,count);
  if(req.query.summary==='true'){
    const [total,active,percentage]=await Promise.all([Coupon.count(),Coupon.count({where:available}),Coupon.count({where:{discountType:'PERCENTAGE'}})]);
    meta.summary={total,active,inactive:total-active,percentage,fixed:total-percentage};
  }
  return success(res,rows,'Đã tải mã giảm giá.',200,meta);
};

export const postCoupons = async (req, res) => {
  const fields = ['code','description','discountType','discountValue','minimumOrderValue','maximumDiscount','usageLimit','usageLimitPerUser','startDate','endDate','isActive'];
  const data = Object.fromEntries(fields.filter(key => req.body[key] !== undefined).map(key => [key, req.body[key]]));
  data.code = String(data.code || '').trim().toUpperCase();
  if (!data.code || data.code.length > 60 || /\s/.test(data.code)) throw new AppError('Mã giảm giá không hợp lệ (không chứa khoảng trắng).', 422);
  if (data.description !== undefined && data.description !== null && (typeof data.description !== 'string' || data.description.length > 500)) throw new AppError('Mô tả mã giảm giá tối đa 500 ký tự.', 422);
  if (data.isActive !== undefined && typeof data.isActive !== 'boolean') throw new AppError('Trạng thái mã giảm giá không hợp lệ.', 422);
  validateCouponFields(data);
  const coupon = await Coupon.create(data);
  await audit(req, 'COUPON_CREATED', 'Coupon', coupon.id, {
    targetLabel: coupon.code,
    snapshot: pickAuditSnapshot(coupon, fields),
  });
  return success(res, coupon, 'Đã tạo mã giảm giá.', 201);
};

export const putCouponsById = async (req, res) => {
  const { coupon, changes } = await sequelize.transaction(async transaction => {
    const current = await Coupon.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!current) throw new AppError('Không tìm thấy mã giảm giá.', 404);
    const allowed = ['code','description','discountType','discountValue','minimumOrderValue','maximumDiscount','usageLimit','usageLimitPerUser','startDate','endDate','isActive'];
    const before = toPlainAuditRecord(current);
    const data = { ...before, ...pick(req.body, allowed) };
    data.code = String(data.code || '').trim().toUpperCase();
    if (!data.code || data.code.length > 60 || /\s/.test(data.code)) throw new AppError('Mã giảm giá không hợp lệ (không chứa khoảng trắng).', 422);
    if (data.description !== undefined && data.description !== null && (typeof data.description !== 'string' || data.description.length > 500)) throw new AppError('Mô tả mã giảm giá tối đa 500 ký tự.', 422);
    if (data.isActive !== undefined && typeof data.isActive !== 'boolean') throw new AppError('Trạng thái mã giảm giá không hợp lệ.', 422);
    validateCouponFields(data);
    for (const key of allowed) current[key] = data[key];
    await current.save({ transaction });
    return { coupon: current, changes: buildFieldChanges(before, current, allowed) };
  });
  await audit(req, 'COUPON_UPDATED', 'Coupon', coupon.id, {
    targetLabel: coupon.code,
    changes,
  });
  return success(res, coupon, 'Đã cập nhật mã giảm giá.');
};

export const deleteCouponsById = async (req, res) => {
  const coupon = await sequelize.transaction(async (transaction) => {
    const locked = await Coupon.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!locked) throw new AppError('Không tìm thấy mã giảm giá.', 404);
    locked.isActive = false;
    await locked.save({ transaction });
    return locked;
  });
  await audit(req, 'COUPON_DISABLED', 'Coupon', coupon.id, {
    targetLabel: coupon.code,
    changes: { isActive: { from: true, to: false } },
  });
  return success(res, null, 'Đã tắt mã giảm giá, giữ lịch sử.');
};
