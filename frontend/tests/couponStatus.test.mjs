import test from 'node:test';
import assert from 'node:assert/strict';
import { couponStatus } from '../src/features/admin/coupons/couponStatus.js';
test('admin coupon status matches availability rules',()=>{
 const now=Date.parse('2026-12-11T05:00:00Z');
 const active={isActive:true,usageLimit:3,usedCount:2};
 assert.equal(couponStatus(active,now).key,'active');
 assert.equal(couponStatus({...active,usedCount:3},now).key,'used');
 assert.equal(couponStatus({...active,startDate:'2026-12-12T00:00:00Z'},now).key,'scheduled');
 assert.equal(couponStatus({...active,endDate:'2026-12-10T00:00:00Z'},now).key,'expired');
 assert.equal(couponStatus({...active,isActive:false},now).key,'disabled');
});
