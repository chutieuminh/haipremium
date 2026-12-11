import test from 'node:test';
import assert from 'node:assert/strict';
import { computeServiceDates, activateOrderItems } from '../src/services/serviceActivation.js';
import { parseDuration } from '../src/services/serviceTerms.js';
import { OrderItem } from '../src/models.js';

const item={durationSnapshot:'1 month',warrantyModeSnapshot:'full'};
test('delivery saves official dates and keeps unused term when renewed early',()=>{
  const r=computeServiceDates(item,new Date('2026-12-20T05:00:00Z'),{previousExpiry:new Date('2027-01-10T05:00:00Z')});
  assert.equal(r.expiresAt.toISOString(),'2027-02-10T05:00:00.000Z');
  assert.equal(r.warrantyExpiresAt.getTime(),r.expiresAt.getTime());
  assert.throws(()=>computeServiceDates(item,new Date('2026-12-20T05:00:00Z'),{previousExpiry:new Date('2027-01-10T05:00:00Z'),expiresAt:new Date('2027-01-20T05:00:00Z')}),{statusCode:422});
});
test('expired renewals start from activation; manual expiry is supported',()=>{
 const now=new Date('2026-12-20T05:00:00Z');
 const r=computeServiceDates({...item,warrantyModeSnapshot:'days',warrantyDaysSnapshot:7},now,{previousExpiry:new Date('2026-12-10T05:00:00Z')});
 assert.equal(r.expiresAt.toISOString(),'2027-01-20T05:00:00.000Z');
 assert.equal(r.warrantyExpiresAt.toISOString(),'2026-12-27T05:00:00.000Z');
 assert.equal(computeServiceDates({durationSnapshot:'custom',warrantyModeSnapshot:'none'},now,{expiresAt:new Date('2027-02-01T00:00:00Z')}).warrantyExpiresAt,null);
});
test('renewal persistence uses owned source and transaction',async t=>{
 const tx={LOCK:{UPDATE:'UPDATE'}};
 t.mock.method(OrderItem,'findOne',async opts=>{assert.equal(opts.include[0].where.userId,9);assert.equal(opts.transaction,tx);return {expiresAt:new Date('2027-01-10T05:00:00Z')};});
 let saved;
 await activateOrderItems({userId:9,renewalItemId:5},[{...item,update:async (data,opts)=>{assert.equal(opts.transaction,tx);saved=data;}}],tx,{},new Date('2026-12-20T05:00:00Z'));
 assert.equal(saved.expiresAt.toISOString(),'2027-02-10T05:00:00.000Z');
});
test('duration rejects decimal and parses compound terms',()=>{
 assert.equal(parseDuration('1.5 months',true),null);
 assert.deepEqual(parseDuration('ChatGPT - 12 tháng'),{amount:12,unit:'month'});
 assert.equal(parseDuration('1,5 months'),null);
 assert.deepEqual(parseDuration('1 year 3 months',true),{parts:[{amount:1,unit:'year'},{amount:3,unit:'month'}]});
 assert.equal(computeServiceDates({durationSnapshot:'1 year 3 months',warrantyModeSnapshot:'none'},new Date('2026-12-11T05:00:00Z')).expiresAt.toISOString(),'2028-03-11T05:00:00.000Z');
});
