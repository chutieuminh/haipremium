import test from 'node:test';
import assert from 'node:assert/strict';
import { getDashboard } from '../src/modules/dashboard/admin.controller.js';
import { Order,OrderItem,Product,User,SupportRequest } from '../src/models.js';
import { sequelize } from '../src/config.js';

const res={status(code){this.code=code;return this;},json(data){return data;}};

test('dashboard still loads core data when optional finance or operations fail',async t=>{
 t.mock.method(User,'findAll',async()=>[{customers:4,newCustomers:1}]);
 t.mock.method(Order,'findAll',async options=>{
  if(options.attributes?.some(a=>Array.isArray(a)&&a[1]==='monthRevenue'))return [{todayRevenue:123000,monthRevenue:123000,totalOrders:2,todayOrders:1,pendingOrders:1,completedOrders:1}];
  if(options.attributes?.includes('extraCost'))throw Object.assign(new Error('optional finance unavailable'),{name:'SequelizeDatabaseError',original:{code:'ER_PARSE_ERROR'}});
  if(options.include?.some(i=>i.as==='items')){
   assert.ok(!options.attributes.includes('extraCost'));
   assert.ok(!options.include[0].attributes.includes('unitCostSnapshot'));
   assert.equal(options.include[0].separate,true);
   return [{id:1,orderCode:'HP-1',total:'123000',orderStatus:'completed',items:[]}];
  }
  if(options.attributes?.some(a=>Array.isArray(a)&&a[1]==='revenue'))return [{date:'2026-12-11',revenue:123000}];
  throw Object.assign(new Error('missing optional field'),{name:'SequelizeDatabaseError',original:{code:'ER_BAD_FIELD_ERROR'}});
 });
 t.mock.method(OrderItem,'findAll',async opts=>{
  if(opts.attributes?.some(a=>Array.isArray(a)&&a[1]==='soldCount'))return [{productId:3,soldCount:2}];
  throw Object.assign(new Error('missing expiry field'),{name:'SequelizeDatabaseError',original:{code:'ER_BAD_FIELD_ERROR'}});
 });
 t.mock.method(Product,'findAll',async()=>[{id:3,name:'Test',logo:'/logo/test.png'}]);
 t.mock.method(SupportRequest,'count',async()=>0);
 t.mock.method(sequelize,'query',async()=>{throw Object.assign(new Error('missing cost field'),{name:'SequelizeDatabaseError',original:{code:'ER_BAD_FIELD_ERROR'}});});
 const response=await getDashboard({user:{role:"admin",adminPermissions:null}},res);
 assert.equal(response.data.stats.monthRevenue,123000);
 assert.equal(response.data.recentOrders[0].total,123000);
 assert.equal(response.data.topProducts[0].soldCount,2);
 assert.equal(response.data.revenueChart[0].revenue,123000);
 assert.equal(response.data.operations,null);
 assert.equal(response.data.finance,null);
 assert.deepEqual(new Set(response.data.warnings),new Set(['operations','finance']));
});

test('dashboard returns 503 when no section can load',async t=>{
 const reject=async()=>{throw new Error('offline');};
 for(const [model,method] of [[Order,'sum'],[Order,'count'],[Order,'findAll'],[User,'findAll'],[OrderItem,'findAll'],[SupportRequest,'count'],[sequelize,'query']])t.mock.method(model,method,reject);
 await assert.rejects(getDashboard({user:{role:"admin",adminPermissions:null}},res),{status:503});
});
