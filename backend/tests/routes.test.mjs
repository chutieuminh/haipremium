import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import app from '../src/app.js';
import { sequelize } from '../src/config.js';
import { Notification, SupportAttachment, SupportRequest, AuditLog, Product, ProductPackage, RefreshToken, User, Order, OrderItem, Cart, CartItem, Coupon, Setting } from '../src/models.js';
import { invalidateSystemControlsCache } from '../src/services/systemControls.js';
test.beforeEach(t => { invalidateSystemControlsCache(); t.mock.method(Setting, 'findAll', async () => []); });
import { signAccessToken, signRefreshToken, hashToken } from '../src/common/tokens.js';

let server;
let base;
const admin = { id: 1, role: 'admin', adminPermissions: null, status: 'active' };
const customer = { id: 2, role: 'customer', status: 'active' };
const token = user => signAccessToken(user, 7, 'test-version');
const request = async (route, {user, method='GET', body, cookie}={}) => {
  const response = await fetch(base + route, {method, headers: {
    ...(user ? {Authorization:'Bearer '+token(user)} : {}),
    ...(cookie ? {Cookie:'hp_refresh='+cookie} : {}),
    ...(body ? {'Content-Type':'application/json'} : {})
  }, ...(body ? {body:JSON.stringify(body)} : {})});
  return { status: response.status, data: await response.json() };
};
test.before(async () => {
  server = app.listen(0,'127.0.0.1');
  await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject)});
  base='http://127.0.0.1:'+server.address().port+'/api/v1';
});
test.after(async()=>{server?.close(); await sequelize.close();});
const mockAuth = t => {
  t.mock.method(RefreshToken,'findOne',async()=>({tokenHash:'test-version',expiresAt:new Date(Date.now()+100000)}));
  t.mock.method(User,'findByPk',async id=>String(id)==='1'?admin:customer);
};
test('public product pagination rejects invalid page', async()=>{
  assert.equal((await request('/products?page=oops')).status,422);
});
test('customer history page keeps ownership, server pagination and global summary', async t=>{
  mockAuth(t);
  t.mock.method(Order,'findAndCountAll',async opts=>{
    assert.equal(opts.where.userId,customer.id);
    assert.equal(opts.limit,8); assert.equal(opts.offset,8);
    assert.equal(opts.distinct,true);
    assert.deepEqual(opts.order,[['total','DESC'],['createdAt','DESC'],['id','DESC']]);
    return {rows:[{id:1,orderCode:'HP123',orderStatus:'completed',total:69000,items:[],internalNote:'private'}],count:9};
  });
  t.mock.method(Order,'findAll',async opts=>{
    assert.deepEqual(opts.where,{userId:customer.id});
    return [{orderStatus:'completed',count:'9',spent:'621000'},{orderStatus:'pending',count:'2',spent:'100000'}];
  });
  const response=await request('/orders/my-orders?view=history&page=2&limit=8&sort=highest&status=completed&q=HP',{user:customer});
  assert.equal(response.status,200);
  assert.equal(response.data.pagination.totalPages,2);
  assert.equal(response.data.pagination.summary.counts.all,11);
  assert.equal(response.data.pagination.summary.spent,621000);
  assert.equal(response.data.data[0].internalNote,undefined);
});
test('non-admin cannot access admin routes',async t=>{
  mockAuth(t);
  assert.equal((await request('/admin/packages',{user:customer})).status,403);
});
test('admin can create package with real Vietnamese model enum',async t=>{
  mockAuth(t);
  t.mock.method(sequelize,'transaction',async cb=>cb({LOCK:{UPDATE:'UPDATE'}}));
  t.mock.method(Product,'findByPk',async()=>({id:1}));
  t.mock.method(ProductPackage,'create',async data=>({...data,id:10}));
  t.mock.method(AuditLog,'create',async()=>({}));
  for(const accountType of ProductPackage.rawAttributes.accountType.values){
    const r=await request('/admin/packages',{user:admin,method:'POST',body:{productId:1,name:'Goi test',duration:'1m',accountType,salePrice:100,stock:1}});
    assert.equal(r.status,201,JSON.stringify(r.data));
  }
});
test('admin package rejects invalid price and status cannot create completed order',async t=>{
  mockAuth(t);
  assert.equal((await request('/admin/packages',{user:admin,method:'POST',body:{productId:1,name:'Test',duration:'1m',accountType:ProductPackage.rawAttributes.accountType.values[0],salePrice:-1}})).status,422);
  assert.equal((await request('/admin/orders',{user:admin,method:'POST',body:{userId:2,packageId:1,quantity:1,orderStatus:'completed'}})).status,422);
});
test('admin package deletion is soft, preserves history, and blocks active combo dependencies',async t=>{
  mockAuth(t);
  t.mock.method(sequelize,'transaction',async cb=>cb({LOCK:{UPDATE:'UPDATE'}}));
  let deleted=0,dependent=true;
  const pkg={id:10,isActive:true,async save(){},async destroy(options){assert.notEqual(options.force,true);deleted++;}};
  t.mock.method(ProductPackage,'findByPk',async()=>pkg);
  t.mock.method(ProductPackage,'findAll',async()=>dependent?[{components:[{packageId:10}]}]:[]);
  t.mock.method(AuditLog,'create',async()=>({}));
  assert.equal((await request('/admin/packages/10',{user:admin,method:'DELETE'})).status,409);
  assert.equal(deleted,0);assert.equal(pkg.isActive,true);
  dependent=false;
  assert.equal((await request('/admin/packages/10',{user:admin,method:'DELETE'})).status,200);
  assert.equal(deleted,1);assert.equal(pkg.isActive,false);
  assert.equal(ProductPackage.options.paranoid,true);
});
test('customer order API removes internal notes', async t=>{
  mockAuth(t);
  t.mock.method(Order,'findAll',async()=>[{id:3,orderCode:'HPTEST',orderStatus:'pending',internalNote:'private',items:[]}]);
  const r=await request('/orders/my-orders',{user:customer});
  assert.equal(r.status,200);assert.equal(r.data.data[0].internalNote,undefined);
});
test('retired favorites API is no longer active',async t=>{
  mockAuth(t);
  for(const url of ['/favorites','/admin/inventories']) {
    const r=await request(url,{user:admin});
    assert.equal(r.status,404);
  }
});

test('refresh rotates one stable session, old cookie cannot refresh and can revoke family on logout',async t=>{
  const previous=signRefreshToken(customer,17);
  const record={id:17,userId:2,tokenHash:hashToken(previous),expiresAt:new Date(Date.now()+100000),revokedAt:null,async save(){}};
  const tx={LOCK:{UPDATE:'UPDATE'}};
  t.mock.method(sequelize,'transaction',async action=>action(tx));
  t.mock.method(User,'findByPk',async()=>customer);
  t.mock.method(RefreshToken,'findOne',async options=>{
    assert.equal(options.lock,tx.LOCK.UPDATE);
    return options.where.tokenHash===record.tokenHash && !record.revokedAt ? record : null;
  });
  t.mock.method(RefreshToken,'update',async(data,opts)=>{
    assert.equal(opts.where.id,17);assert.equal(opts.where.userId,2);
    record.revokedAt=data.revokedAt;return [1];
  });
  t.mock.method(AuditLog,'create',async()=>({}));
  const refreshed=await request('/auth/refresh',{method:'POST',cookie:previous});
  assert.equal(refreshed.status,200);
  assert.notEqual(record.tokenHash,hashToken(previous));
  assert.equal((await request('/auth/refresh',{method:'POST',cookie:previous})).status,401);
  assert.equal((await request('/auth/logout',{method:'POST',cookie:previous})).status,200);
  assert.ok(record.revokedAt);
});

test('checkout uses authoritative snapshot, creates once, retries and recovers',async t=>{
 mockAuth(t);
 const tx={LOCK:{UPDATE:'UPDATE'}};
 t.mock.method(sequelize,'transaction',async cb=>cb(tx));
 const product={id:4,name:'Test',slug:'test',status:'active',category:{isActive:true}};
 const pkg={id:12,name:'Goi test',accountType:'Private',salePrice:95000,stock:5,isActive:true,product,async save(){}};
 let selection=[{id:6,quantity:2,package:pkg}], order=null,item=null,created=0,notices=0;
 t.mock.method(Notification,'create',async(data,options)=>{assert.equal(data.userId,2);assert.equal(options.transaction,tx);notices++;});
 t.mock.method(Cart,'findOrCreate',async()=>[{id:1}]);
 t.mock.method(Cart,'findByPk',async()=>({id:1,get:()=>({items:selection})}));
 t.mock.method(ProductPackage,'findByPk',async()=>pkg);
 t.mock.method(Order,'findOne',async opts=>order&&order.orderCode===opts.where.orderCode?{...order,items:[item]}:null);
 t.mock.method(Order,'create',async data=>{created++;order={...data,id:3};return order});
 t.mock.method(OrderItem,'create',async data=>{item={...data,id:5};return item;});
 t.mock.method(CartItem,'destroy',async()=>{selection=[];return 1});
 t.mock.method(Order,'findByPk',async()=>({...order,items:[item]}));
 t.mock.method(AuditLog,'create',async()=>({}));
 const body={requestId:'a3cf0ced-3f5d-4e72-82fe-811a9c128f1d',customerName:'Test Customer',customerEmail:'test@example.com',customerPhone:'0900000000',expectedPackageId:12,expectedQuantity:2,expectedUnitPrice:95000,expectedTotal:190000};
 const mismatch=await request('/orders',{user:customer,method:'POST',body:{...body,expectedPackageId:99}});
 assert.equal(mismatch.status,409);assert.equal(created,0);assert.equal(pkg.stock,5);
 const first=await request('/orders',{user:customer,method:'POST',body});
 assert.equal(first.status,201,JSON.stringify(first.data));assert.equal(created,1);assert.equal(pkg.stock,5);
 const again=await request('/orders',{user:customer,method:'POST',body});
 assert.equal(again.status,200,JSON.stringify(again.data));assert.equal(created,1);assert.equal(pkg.stock,5);
 assert.equal(first.data.data.orderCode,again.data.data.orderCode);assert.equal(notices,1);
 const recovered=await request('/orders/requests/'+body.requestId,{user:customer});
 assert.equal(recovered.status,200);assert.equal(recovered.data.data.orderCode,first.data.data.orderCode);
});

test('reselecting an existing package sets quantity rather than adding to it', async t => {
 mockAuth(t);
 const tx = { LOCK: { UPDATE: 'UPDATE' } };
 t.mock.method(sequelize, 'transaction', async cb => cb(tx));
 const pkg = {id:12, name:'Test', salePrice:100, isActive:true, product:{id:4,name:'Test',slug:'test',status:'active',category:{isActive:true}}};
 const item = {id:7,quantity:3,package:pkg,async save(){}};
 t.mock.method(Cart,'findOrCreate',async()=>[{id:1}]);
 t.mock.method(Cart,'findByPk',async()=>({id:1,get:()=>({items:[item]})}));
 t.mock.method(ProductPackage,'findOne',async()=>pkg);
 t.mock.method(CartItem,'findOne',async()=>item);
 t.mock.method(CartItem,'destroy',async()=>0);
 const result=await request('/cart/items',{user:customer,method:'POST',body:{packageId:12,quantity:2}});
 assert.equal(result.status,201);
 assert.equal(result.data.data[0].quantity,2);
});

test('switching package clears old selection before inserting under unique cart key',async t=>{
 mockAuth(t);
 const tx={LOCK:{UPDATE:'UPDATE'}};
 t.mock.method(sequelize,'transaction',async cb=>cb(tx));
 const pkg={id:12,name:'New package',accountType:'Private',salePrice:100,stock:5,isActive:true,product:{id:4,name:'Test',slug:'test',status:'active',category:{isActive:true}}};
 let selection=[{id:6,quantity:1,package:{id:11}}];
 t.mock.method(Cart,'findOrCreate',async()=>[{id:1}]);
 t.mock.method(Cart,'findByPk',async()=>({id:1,get:()=>({items:selection})}));
 t.mock.method(ProductPackage,'findOne',async()=>pkg);
 t.mock.method(CartItem,'findOne',async()=>null);
 t.mock.method(CartItem,'destroy',async()=>{selection=[];return 1});
 t.mock.method(CartItem,'create',async data=>{assert.equal(selection.length,0);selection.push({id:7,quantity:data.quantity,package:pkg});return selection[0]});
 const result=await request('/cart/items',{user:customer,method:'POST',body:{packageId:12,quantity:1}});
 assert.equal(result.status,201,JSON.stringify(result.data));assert.equal(result.data.data.length,1);assert.equal(result.data.data[0].packageId,12);
});

test('notifications require login and return only current user notifications',async t=>{
 assert.equal((await request('/notifications')).status,401);
 mockAuth(t);
 t.mock.method(Notification,'findAndCountAll',async opts=>{assert.equal(opts.where.userId,2);assert.equal(opts.where.isRead,false);return {rows:[{id:7,title:'Order',isRead:false}],count:1};});
 t.mock.method(Notification,'count',async opts=>{assert.deepEqual(opts.where,{userId:2,isRead:false});return 1;});
 const r=await request('/notifications?unread=true&page=1&limit=10',{user:customer});assert.equal(r.status,200);assert.equal(r.data.pagination.unread,1);assert.equal(r.data.data[0].id,7);
});
test('notification read endpoints are owner-scoped and idempotent',async t=>{
 mockAuth(t);let ownRead=false;
 t.mock.method(Notification,'update',async(data,opts)=>{assert.equal(opts.where.userId,2);assert.equal(opts.where.isRead,false);assert.equal(data.isRead,true);if(opts.where.id==='7'&&!ownRead){ownRead=true;return [1];}return [0];});
 t.mock.method(Notification,'findOne',async opts=>{assert.equal(opts.where.userId,2);return opts.where.id==='7'?{id:7}:null;});
 assert.equal((await request('/notifications/7/read',{user:customer,method:'PUT'})).status,200);
 assert.equal((await request('/notifications/7/read',{user:customer,method:'PUT'})).status,200);
 assert.equal((await request('/notifications/8/read',{user:customer,method:'PUT'})).status,404);
 assert.equal((await request('/notifications/read-all',{user:customer,method:'PUT'})).status,200);
});

test('support update notifies the owner once only when content or status changes',async t=>{
 mockAuth(t);const tx={LOCK:{UPDATE:'UPDATE'}},support={id:4,userId:2,status:'open',adminReply:null,async save(){}};let notices=0;
 t.mock.method(sequelize,'transaction',async cb=>cb(tx));t.mock.method(SupportRequest,'findByPk',async(id,opts)=>{assert.equal(opts.lock,'UPDATE');return support;});
 t.mock.method(Notification,'create',async(data,opts)=>{assert.equal(data.userId,2);assert.equal(data.link,'/account?tab=support');assert.equal(opts.transaction,tx);notices++;});
 t.mock.method(AuditLog,'create',async()=>({}));
 const body={status:'resolved',adminReply:'Test response'};
 assert.equal((await request('/admin/support-requests/4',{user:admin,method:'PUT',body})).status,200);
 assert.equal((await request('/admin/support-requests/4',{user:admin,method:'PUT',body})).status,200);assert.equal(notices,1);
});

test('support multipart accepts up to three valid images atomically and returns metadata only',async t=>{
 mockAuth(t);const tx={LOCK:{UPDATE:'UPDATE'}};const png=await readFile(new URL('../../frontend/public/assets/logos/adobe.png',import.meta.url));let saved=0;
 t.mock.method(sequelize,'transaction',async cb=>cb(tx));t.mock.method(Order,'findOne',async opts=>{assert.equal(opts.where.userId,2);return{id:4};});
 t.mock.method(SupportRequest,'create',async(data,opts)=>{assert.equal(opts.transaction,tx);assert.equal(data.userId,2);return{id:9,get:()=>({...data,id:9})};});
 t.mock.method(SupportAttachment,'create',async(data,opts)=>{assert.equal(opts.transaction,tx);assert.equal(data.requestId,9);assert.deepEqual(data.content,png);return{id:++saved,mimeType:data.mimeType,byteSize:data.byteSize,content:png};});
 const form=new FormData();form.append('subject','Test attachment');form.append('message','Testing image attachment');form.append('orderId','4');for(let i=0;i<3;i++)form.append('images',new Blob([png],{type:'image/png'}),`${i}.png`);
 const response=await fetch(base+'/support-requests',{method:'POST',headers:{Authorization:'Bearer '+token(customer)},body:form});const result=await response.json();assert.equal(response.status,201,JSON.stringify(result));assert.equal(saved,3);assert.equal(result.data.attachments.length,3);assert.equal(result.data.attachments[0].content,undefined);
});
test('support upload rejects fake image data before writing',async t=>{
 mockAuth(t);t.mock.method(SupportRequest,'create',async()=>{assert.fail('must not create request');});const form=new FormData();form.append('subject','Test attachment');form.append('message','Testing invalid image');form.append('images',new Blob(['fake'],{type:'image/png'}),'bad.png');const response=await fetch(base+'/support-requests',{method:'POST',headers:{Authorization:'Bearer '+token(customer)},body:form});assert.equal(response.status,422);
});
test('support image read is limited to owner or admin and checks attachment parent',async t=>{
 mockAuth(t);const content=Buffer.from('test image');t.mock.method(SupportRequest,'findOne',async opts=>{if(opts.where.userId!==undefined)assert.equal(opts.where.userId,2);return opts.where.id==='9'?{id:9}:null;});t.mock.method(SupportAttachment,'findOne',async opts=>{assert.equal(opts.where.requestId,9);return opts.where.id==='7'?{content,mimeType:'image/png'}:null;});
 for(const user of [customer,admin]){const r=await fetch(base+'/support-requests/9/attachments/7',{headers:{Authorization:'Bearer '+token(user)}});assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.deepEqual(Buffer.from(await r.arrayBuffer()),content);}
 assert.equal((await request('/support-requests/10/attachments/7',{user:customer})).status,404);assert.equal((await request('/support-requests/9/attachments/8',{user:customer})).status,404);assert.equal((await request('/support-requests/9/attachments/7')).status,401);
});

test('admin products exposes actual completed sales and ignores stored marketing counts',async t=>{
 mockAuth(t);const product={id:6,name:'Test',slug:'test',soldCount:7347,actualSoldCount:'3',packages:[]};
 t.mock.method(Product,'findAndCountAll',async opts=>{const [expression,alias]=opts.attributes.include[0];assert.equal(alias,'actualSoldCount');assert.match(expression.val,/SUM\(oi\.quantity\)/);assert.match(expression.val,/o\.orderStatus = 'completed'/);return{rows:[product,{...product,id:7,actualSoldCount:'0'}],count:2};});
 const r=await request('/admin/products?limit=30&page=1',{user:admin});assert.equal(r.status,200);assert.deepEqual(r.data.data.map(x=>x.soldCount),[3,0]);
});
test('public popular sort uses completed sales instead of imported counters',async t=>{
 t.mock.method(Product,'findAndCountAll',async opts=>{assert.match(opts.order[0][0].val,/o\.orderStatus = 'completed'/);return{rows:[{id:6,soldCount:7347,actualSoldCount:'2',packages:[]}],count:1};});
 const r=await request('/products?sort=popular');assert.equal(r.status,200);assert.equal(r.data.data[0].soldCount,2);
});

test('admin order pagination filters normalized states and totals across all records',async t=>{
 mockAuth(t);
 t.mock.method(Order,'findAndCountAll',async opts=>{assert.equal(opts.limit,30);assert.equal(opts.offset,30);assert.deepEqual(opts.order,[['total','DESC'],['id','DESC']]);assert.ok(opts.where.orderStatus);return {rows:[],count:31};});
 t.mock.method(Order,'findAll',async()=>[{orderStatus:'paid',count:3,amount:'300'},{orderStatus:'completed',count:2,amount:'200'},{orderStatus:'refunded',count:1,amount:'100'}]);
 const r=await request('/admin/orders?page=2&limit=30&status=processing&sort=highest&summary=true',{user:admin});
 assert.equal(r.status,200);assert.equal(r.data.pagination.totalPages,2);
 assert.deepEqual(r.data.pagination.summary,{all:6,pending:0,processing:3,completed:2,cancelled:1,totalValue:500,completedRevenue:200});
});
test('admin package page exposes global product counts and filters server-side',async t=>{
 mockAuth(t);
 t.mock.method(ProductPackage,'findAndCountAll',async opts=>{assert.equal(opts.limit,30);assert.equal(opts.where.productId,'5');assert.equal(opts.where.isActive,true);assert.deepEqual(opts.order,[['salePrice','ASC'],['id','DESC']]);return {rows:[],count:0};});
 t.mock.method(ProductPackage,'count',async opts=>opts.where?.isActive?4:opts.where?2:8);
 t.mock.method(ProductPackage,'findAll',async()=>[{productId:5,count:8}]);
 const r=await request('/admin/packages?page=1&limit=30&productId=5&status=active&sort=price_asc&summary=true',{user:admin});
 assert.equal(r.status,200);assert.deepEqual(r.data.pagination.summary.productCounts,{'5':8});
 assert.equal(r.data.pagination.summary.total,8);
});
test('admin coupon summary excludes scheduled and exhausted codes using backend availability filter',async t=>{
 mockAuth(t);
 t.mock.method(Coupon,'findAndCountAll',async opts=>{assert.equal(opts.limit,30);assert.ok(opts.where[Symbol.for('and')]);return {rows:[],count:2};});
 t.mock.method(Coupon,'count',async(opts)=>!opts?.where?6:opts.where.discountType?4:2);
 const r=await request('/admin/coupons?page=1&limit=30&status=active&summary=true',{user:admin});
 assert.equal(r.status,200);assert.deepEqual(r.data.pagination.summary,{total:6,active:2,inactive:4,percentage:4,fixed:2});
});

test('admin may correct official dates of an already delivered order without completing it again',async t=>{
 mockAuth(t);
 const tx={LOCK:{UPDATE:'UPDATE'}};
 t.mock.method(sequelize,'transaction',async cb=>cb(tx));
 const record={id:1,orderStatus:'completed',completedAt:new Date('2026-01-01T05:00:00Z'),async save(){}};
 t.mock.method(Order,'findByPk',async()=>record);
 let saved;
 t.mock.method(OrderItem,'findAll',async()=>[{id:8,durationSnapshot:'1 month',warrantyModeSnapshot:'full',async update(d){saved=d;}}]);
 t.mock.method(Order,'findOne',async()=>null);
 t.mock.method(AuditLog,'create',async()=>({}));
 const response=await request('/admin/orders/1',{user:admin,method:'PUT',body:{serviceDates:{expiresAt:'2026-02-15T05:00:00Z'}}});
 assert.equal(response.status,200);
 assert.equal(saved.expiresAt.toISOString(),'2026-02-15T05:00:00.000Z');
 assert.equal(saved.warrantyExpiresAt.getTime(),saved.expiresAt.getTime());
 assert.equal(record.orderStatus,'completed');
});

test('new admin operations endpoints reject customers before data access',async t=>{
 mockAuth(t);
 for(const path of ['/admin/services','/admin/users/2/overview','/admin/finance','/admin/finance/export','/admin/alerts','/admin/audit-logs','/admin/sessions']){
  const r=await request(path,{user:customer});assert.equal(r.status,403,path);
 }
 const r=await request('/admin/sessions/revoke-others',{user:customer,method:'POST',body:{}});assert.equal(r.status,403);
});
