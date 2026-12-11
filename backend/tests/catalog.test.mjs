import test from 'node:test';
import assert from 'node:assert/strict';
import { packageDisplayLabel, packageWarrantyMode, serializeProduct } from '../src/common/serializers.js';
import { validatePackage } from '../src/services/validation.js';
import { ensureCatalogColumns, ensureFinanceColumns } from '../src/services/catalogSchema.js';

test('package labels preserve original names exactly',()=>{
  assert.equal(packageDisplayLabel({name:'Chat GPT Plus - 1 tháng - Dùng chung 2-4 người - Bảo hành trọn gói',duration:'1 tháng'},'ChatGPT Plus'),'Chat GPT Plus - 1 tháng - Dùng chung 2-4 người - Bảo hành trọn gói');
  assert.equal(packageDisplayLabel({name:'Gói A - Gói B',duration:'1 tháng'},'Canva'),'Gói A - Gói B');
  assert.equal(packageWarrantyMode({name:'1 tháng - Bảo hành trọn gói',warrantyDays:30}),'full');
  assert.equal(packageWarrantyMode({name:'Gói cũ',warrantyDays:0}),'none');
});
test('package order and lowest active package price remain independent',()=>{
  const product=serializeProduct({id:1,name:'ChatGPT',packages:[{id:1,name:'A',salePrice:69000,sortOrder:2,isActive:true},{id:2,name:'B',salePrice:99000,sortOrder:1,isActive:true},{id:3,name:'C',salePrice:1,isActive:false}]});
  assert.equal(product.price,69000);assert.deepEqual(product.packages.map(p=>p.id),[2,1]);
});
test('new warranty modes reject inconsistent fields',()=>{
  const base={name:'Gói thử',duration:'1 tháng',salePrice:100,originalPrice:0};
  assert.doesNotThrow(()=>validatePackage({...base,warrantyMode:'full',warrantyDays:30,sortOrder:1}));
  assert.throws(()=>validatePackage({...base,warrantyMode:'days',warrantyDays:0}));
  assert.throws(()=>validatePackage({...base,warrantyMode:'none',warrantyDays:30}));
});
test('catalog schema migration adds only missing columns and is repeatable',async()=>{
  const tables={users:{},products:{},product_packages:{},order_items:{},orders:{},support_requests:{}};let adds=0;const indexes=[];
  const query={describeTable:async t=>({...tables[t]}),addColumn:async(t,c,d)=>{adds++;tables[t][c]=d;},showIndex:async()=>indexes,addIndex:async(t,fields,opts)=>indexes.push(opts)};
  await ensureCatalogColumns(query);await ensureCatalogColumns(query);
  assert.equal(adds,25);assert.equal(indexes.length,6);assert.ok(tables.support_requests.telegramPending);assert.ok(tables.users.googleSubject);assert.ok(tables.users.adminPermissions);assert.ok(indexes.some(i=>i.name==="hp_users_google_subject" && i.unique));
});


test('finance schema repairs missing legacy columns without modifying existing cost fields',async()=>{
 const tables={orders:{extraCost:{}},order_items:{},product_packages:{costPrice:{}}};const added=[];
 const query={describeTable:async t=>tables[t],addColumn:async(t,c,d)=>{added.push([t,c]);tables[t][c]=d;}};
 await ensureFinanceColumns(query);await ensureFinanceColumns(query);
 assert.deepEqual(added,[['order_items','unitCostSnapshot']]);
});
