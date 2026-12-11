import test from 'node:test';
import assert from 'node:assert/strict';
import { buildUserServices, estimateDurationDays, parseDuration, addServiceDuration, formatServiceDate, remainingTimeLabel } from '../src/features/services/serviceRecords.js';

const item = {id:5, productId:1, packageId:2, packageName:'Old package', durationSnapshot:'12 tháng', warrantyDaysSnapshot:0, warrantyModeSnapshot:'none'};
const order = {id:3, orderStatus:'completed', completedAt:'2026-12-11T05:00:00Z', items:[item]};
const catalog = [{id:1, packages:[{id:2,duration:'6 tháng',warrantyDays:180,warrantyMode:'full'}]}];

test('service terms are fixed at purchase and calendar years are not 360 days', () => {
  const [service] = buildUserServices([order], catalog, '2026-12-11T05:00:00Z');
  assert.equal(service.durationDays,365);
  assert.equal(service.daysLeft,365);
  assert.equal(service.warrantyDays,0);
  assert.equal(formatServiceDate(service.endDate),'11/12/2027');
  assert.equal(estimateDurationDays({packageName:'Original 12 tháng'},catalog[0].packages[0],order.completedAt),365);
});

test('month duration respects local calendar and end-of-month clamping', () => {
  assert.equal(formatServiceDate(addServiceDuration('2026-12-10T05:00:00Z',parseDuration('1 tháng'))),'10/1/2027');
  assert.equal(formatServiceDate(addServiceDuration('2028-01-31T05:00:00Z',parseDuration('1 tháng'))),'29/2/2028');
  assert.equal(formatServiceDate(addServiceDuration('2028-02-29T05:00:00Z',parseDuration('1 năm'))),'28/2/2029');
  const [svc] = buildUserServices([{...order,completedAt:'2026-12-10T05:00:00Z',items:[{...item,durationSnapshot:'1 tháng'}]}],[], '2026-12-11T04:00:00Z');
  assert.equal(svc.daysLeft,30);
  assert.equal(remainingTimeLabel(svc.remainingMs),'Còn 30 ngày 1 giờ');
  assert.equal(svc.durationDays,31);
});

test('remaining time uses actual elapsed time, not crossing midnight', () => {
  const o={...order,items:[{...item,durationSnapshot:'1 ngày'}]};
  const [today]=buildUserServices([o],[],'2026-12-11T17:01:00Z');
  assert.equal(today.daysLeft,0);
  assert.equal(today.state,'expiring');
  assert.equal(remainingTimeLabel(today.remainingMs),'Còn 11 giờ 59 phút');
  const [expired]=buildUserServices([o],[],'2026-12-12T05:00:00Z');
  assert.equal(expired.daysLeft,0);
  assert.equal(expired.state,'expired');
  assert.equal(expired.remainingPct,0);
});

test('warranty is independent except full-term warranty; pending and unknown duration have no invented dates', () => {
  const [full]=buildUserServices([{...order,items:[{...item,warrantyModeSnapshot:'full',warrantyDaysSnapshot:360}]}],[],order.completedAt);
  assert.equal(full.warrantyDays,365);
  assert.equal(full.warrantyEndDate.getTime(),full.endDate.getTime());
  const [fixed]=buildUserServices([{...order,items:[{...item,warrantyModeSnapshot:'days',warrantyDaysSnapshot:30}]}],[],'2027-01-12T05:00:00Z');
  assert.equal(fixed.warrantyActive,false);
  assert.equal(fixed.state,'active');
  const [pending]=buildUserServices([{...order,orderStatus:'pending'}],[],order.completedAt);
  assert.equal(pending.startDate,null);
  assert.equal(pending.endDate,null);
  assert.equal(pending.remainingPct,0);
  const [unknown]=buildUserServices([{...order,items:[{...item,durationSnapshot:'custom',warrantyDaysSnapshot:30}]}],[],order.completedAt);
  assert.equal(unknown.endDate,null);
  assert.equal(unknown.daysLeft,null);
});
test('refunded orders are excluded from services', () => {
  assert.deepEqual(buildUserServices([{orderStatus:'refunded',items:[item]}]),[]);
});

test('countdown is precise across midnight and never rounds up partial days', () => {
  const o={...order,items:[{...item,durationSnapshot:'30 ngày'}]};
  const [svc]=buildUserServices([o],[],'2026-12-12T06:30:00Z');
  assert.equal(svc.daysLeft,28);
  assert.equal(remainingTimeLabel(svc.remainingMs),'Còn 28 ngày 22 giờ 30 phút');
  assert.equal(remainingTimeLabel(500),'Còn dưới 1 phút');
  assert.equal(remainingTimeLabel(0),'Đã hết hạn');
  const [missing]=buildUserServices([{...o,completedAt:null,createdAt:o.completedAt}],[],o.completedAt);
  assert.equal(missing.endDate,null);
  assert.equal(missing.remainingMs,null);
});

test('stored expiry wins and completed renewal replaces old card',()=>{
 const o={...order,items:[{...item,activatedAt:order.completedAt,expiresAt:'2027-01-01T05:00:00Z'}]};
 const renewed={...order,id:4,renewalItemId:5,items:[{...item,id:6,activatedAt:'2026-12-20T05:00:00Z',expiresAt:'2027-02-01T05:00:00Z'}]};
 const [svc]=buildUserServices([o,renewed],catalog,'2026-12-20T05:00:00Z');
 assert.equal(svc.itemId,6);
 assert.equal(svc.expiryEstimated,false);
 assert.equal(svc.endDate.toISOString(),'2027-02-01T05:00:00.000Z');
 assert.equal(buildUserServices([o,renewed],catalog,'2026-12-20T05:00:00Z').length,1);
});
test('invalid durations never become a different number',()=>{
 assert.equal(parseDuration('1.5 months'),null);
 assert.deepEqual(parseDuration('ChatGPT - 12 tháng'),{amount:12,unit:'month'});
 assert.equal(parseDuration('1,5 months'),null);
 assert.equal(formatServiceDate(addServiceDuration('2026-12-11T05:00:00Z',parseDuration('1 năm 3 tháng',true))),'11/3/2028');
});
