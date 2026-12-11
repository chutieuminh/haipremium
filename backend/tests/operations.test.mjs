import test from 'node:test';
import assert from 'node:assert/strict';
import { orderProfit, getServices, revokeAdminSessions, financeSummary, getFinance, withFinanceSchemaRetry } from '../src/modules/operations/admin.controller.js';
import { serializeOrder, serializePackage, safeUser } from '../src/common/serializers.js';
import { Order, OrderItem, RefreshToken, AuditLog, Setting } from '../src/models.js';
test('unknown cost is never treated as zero, cost uses quantity and extra expenses',()=>{
 const o={id:1,total:'100000',extraCost:'5000',items:[{unitCostSnapshot:'30000',quantity:2}]};
 assert.equal(orderProfit(o).profit,35000);
 assert.equal(orderProfit({...o,items:[{unitCostSnapshot:null,quantity:1}]}).profit,null);
 assert.equal(orderProfit({...o,items:[{unitCostSnapshot:0,quantity:1}]}).profit,95000);
});
test('public serializer strips cost and operational state',()=>{
 const item={id:1,unitCostSnapshot:50,unitPrice:100,lineTotal:100,package:{id:1,salePrice:100,costPrice:50}};
 const order={id:1,total:100,extraCost:5,telegramAttempts:2,telegramPending:true,items:[item]};
 const publicOrder=serializeOrder(order,{customer:true});
 assert.equal(publicOrder.extraCost,undefined);
 assert.equal(publicOrder.telegramAttempts,undefined);
 assert.equal(publicOrder.items[0].unitCostSnapshot,undefined);
 assert.equal(publicOrder.items[0].package.costPrice,undefined);
 assert.equal(serializePackage(item.package).costPrice,undefined);
 assert.equal(safeUser({id:1,internalNote:'private'}).internalNote,undefined);
 assert.equal(serializeOrder(order).items[0].unitCostSnapshot,50);
});
test('service list uses backend pagination and actual status counts',async t=>{
 t.mock.method(Setting,'findAll',async()=>[]);
 let list;
 t.mock.method(OrderItem,'findAndCountAll',async opts=>{list=opts;return {rows:[],count:31};});
 t.mock.method(OrderItem,'findAll',async()=>[{all:9,active:3,expiring:3,expired:3,unknown:0,renewal:1}]);
 const res={status(){return this;},json(x){return x;}};
 const r=await getServices({query:{page:2,limit:30,status:'expired',q:'abc'}},res);
 assert.equal(list.offset,30);
 assert.equal(r.pagination.totalPages,2);
 assert.equal(r.pagination.summary.expired,3);
});
test('admin revocation only affects own other sessions',async t=>{
 let where;
 t.mock.method(RefreshToken,'update',async (_data,opts)=>{where=opts.where;return [1];});
 t.mock.method(AuditLog,'create',async()=>({}));
 const res={status(){return this;},json(x){return x;}};
 await revokeAdminSessions({user:{id:2},authSessionId:4},res);
 assert.equal(where.userId,2);
 assert.equal(where.id[Symbol.for('ne')],4);
});


test('finance summary uses actual completed order costs and preserves unknown costs',async t=>{
 const rows=[
  {id:1,total:'100000',extraCost:'5000',items:[{unitCostSnapshot:'30000',quantity:2}]},
  {id:2,total:'40000',extraCost:'0',items:[{unitCostSnapshot:null,quantity:1}]},
 ];
 t.mock.method(Order,'findAll',async opts=>{assert.ok(opts.include[0].separate);assert.equal(opts.limit,250);assert.ok(opts.attributes.includes('extraCost'));return rows;});
 const result=await financeSummary({orderStatus:'completed'});
 assert.deepEqual(result,{revenue:140000,knownProfit:35000,missing:1});
});
test('finance report and product summaries allocate exact cents without leaking revenue on joins',async t=>{
 const row={id:1,total:'100.01',subtotal:'120',extraCost:'0.01',items:[
 {id:1,productId:1,productName:'A',lineTotal:'60',unitCostSnapshot:'20',quantity:1},
 {id:2,productId:2,productName:'B',lineTotal:'60',unitCostSnapshot:'10',quantity:2}
 ]};
 t.mock.method(Order,'findAll',async()=>[row]);
 t.mock.method(Order,'count',async()=>1);
 const res={status(){return this},json(x){return x}};
 const r=await getFinance({query:{from:'2026-12-01',to:'2026-12-11'}},res);
 assert.equal(r.pagination.summary.revenue,100.01);
 assert.equal(r.pagination.summary.knownProfit,60);
 assert.equal(r.pagination.summary.orderCount,1);
 assert.equal(r.pagination.summary.knownCount,1);
 assert.equal(r.pagination.summary.knownRevenue,100.01);
 assert.equal(r.pagination.summary.totalCost,40);
 assert.equal(r.pagination.summary.totalExtra,0.01);
 assert.equal(r.pagination.summary.byProduct.reduce((s,p)=>s+p.quantity,0),3);
 assert.equal(Math.round(r.pagination.summary.byProduct.reduce((s,p)=>s+p.revenue,0)*100),10001);
 assert.equal(Math.round(r.pagination.summary.byProduct.reduce((s,p)=>s+p.knownProfit,0)*100),6000);
});
test('finance report supports search and cost-status filter without altering period summary',async t=>{
 const captured=[];
 const row={id:1,orderCode:'HP-001',customerName:'Nguyen Van A',total:'200000',extraCost:'0',items:[{id:1,productId:1,productName:'A',lineTotal:'200000',unitCostSnapshot:null,quantity:1}]};
 t.mock.method(Order,'findAll',async opts=>{captured.push(opts);return [row];});
 t.mock.method(Order,'count',async()=>1);
 const res={status(){return this},json(x){return x}};
 const r=await getFinance({query:{from:'2026-12-01',to:'2026-12-11',filter:'missing',q:'HP-001'}},res);
 assert.equal(r.data[0].customerName,'Nguyen Van A');
 assert.equal(r.pagination.summary.missing,1);
 assert.ok(Array.isArray(captured[0].where[Symbol.for('and')]));
 assert.equal(captured[0].where[Symbol.for('and')].length,2);
});
test('missing finance column repairs only once and retries, other errors propagate',async()=>{
 let calls=0,repairs=0;
 const result=await withFinanceSchemaRetry(async()=>{
  if(++calls===1)throw {original:{code:'ER_BAD_FIELD_ERROR',sqlMessage:"Unknown column 'extraCost'"}};
  return 'ok';
 },async()=>{repairs++;});
 assert.equal(result,'ok');assert.equal(calls,2);assert.equal(repairs,1);
 await assert.rejects(withFinanceSchemaRetry(async()=>{throw new Error('offline');},async()=>{repairs++;}),/offline/);
 assert.equal(repairs,1);
});
