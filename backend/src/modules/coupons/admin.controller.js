import { Op } from 'sequelize';
import { sequelize } from "../../config.js";
import { Coupon } from "../../models.js";

import { AppError, success } from '../../common/http.js';
import { audit } from '../../common/audit.js';

import { validateCouponFields } from "../../services/coupons.js";

import { pick } from "../../services/validation.js";
import { optionalPage, pageMeta } from "../admin-shared.js";

export const getCoupons = async (req,res)=>{
  const where={};if(req.query.q){const q='%'+String(req.query.q)+'%';where[Op.or]=[{code:{[Op.like]:q}},{description:{[Op.like]:q}}];}
  const opts={where,order:[['createdAt','DESC'],['id','DESC']]};const page=optionalPage(req.query);
  if(!page)return success(res,await Coupon.findAll(opts));
  const {rows,count}=await Coupon.findAndCountAll({...opts,limit:page.limit,offset:page.offset});return success(res,rows,'Đã tải mã giảm giá.',200,pageMeta(page,count));
};

export const postCoupons = async (req, res) => {
  const fields = ['code','description','discountType','discountValue','minimumOrderValue','maximumDiscount','usageLimit','usageLimitPerUser','startDate','endDate','isActive'];
  const data = Object.fromEntries(fields.filter(key => req.body[key] !== undefined).map(key => [key, req.body[key]]));
  data.code = String(data.code).trim().toUpperCase();
  if (!data.code || data.code.length > 60) throw new AppError('Mã giảm giá không hợp lệ.', 422);
  validateCouponFields(data);
  const coupon = await Coupon.create(data);
  await audit(req, 'COUPON_CREATED', 'Coupon', coupon.id);
  return success(res, coupon, 'Đã tạo mã giảm giá.', 201);
};

export const putCouponsById = async (req, res) => {
  const coupon = await sequelize.transaction(async transaction => {
    const current = await Coupon.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!current) throw new AppError('Không tìm thấy mã giảm giá.', 404);
    const allowed = ['code','description','discountType','discountValue','minimumOrderValue','maximumDiscount','usageLimit','usageLimitPerUser','startDate','endDate','isActive'];
    const data = { ...current.get({ plain: true }), ...pick(req.body, allowed) };
    data.code = String(data.code).trim().toUpperCase();
    if (!data.code || data.code.length > 60) throw new AppError('Mã giảm giá không hợp lệ.', 422);
    validateCouponFields(data);
    for (const key of allowed) current[key] = data[key];
    await current.save({ transaction });
    return current;
  });
  await audit(req, 'COUPON_UPDATED', 'Coupon', coupon.id);
  return success(res, coupon, 'Đã cập nhật mã giảm giá.');
};

export const deleteCouponsById = async (req, res) => {
  const coupon = await Coupon.findByPk(req.params.id);
  if (!coupon) throw new AppError('Không tìm thấy mã giảm giá.', 404);
  coupon.isActive = false;
  await coupon.save();
  await audit(req, 'COUPON_DISABLED', 'Coupon', coupon.id);
  return success(res, null, 'Đã tắt mã giảm giá, giữ lịch sử.');
};
