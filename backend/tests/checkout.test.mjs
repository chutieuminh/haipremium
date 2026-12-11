import test from 'node:test';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { assertCheckoutSnapshot, assertReplay, requestOrderCode } from '../src/services/checkout.js';
import { expireReservations } from '../src/services/maintenance.js';
import { validateImageBuffer } from '../src/services/imageValidation.js';
import { sequelize } from '../src/config.js';
import { Notification, Order, OrderItem, ProductPackage, Setting } from '../src/models.js';
const key='f3cf0ced-3f5d-4e72-82fe-811a9c128f1d';
const quote={expectedPackageId:12,expectedQuantity:2,expectedUnitPrice:95000,expectedTotal:180000};
test('request key deterministic, account scoped and expiry namespace scoped',()=>{
 assert.equal(requestOrderCode(7,key),requestOrderCode(7,key.toUpperCase()));
 assert.notEqual(requestOrderCode(7,key),requestOrderCode(8,key));
 assert.ok(requestOrderCode(7,key,'HPA').startsWith('HPA'));
});
test('checkout rejects different tab, quantity, price, or discount',()=>{
 const item={packageId:12,quantity:2};assert.doesNotThrow(()=>assertCheckoutSnapshot(item,95000,10000,quote));
 for(const [actual,price,discount] of [[{...item,packageId:13},95000,10000],[{...item,quantity:1},95000,10000],[item,96000,10000],[item,95000,0]])
 assert.throws(()=>assertCheckoutSnapshot(actual,price,discount,quote),{statusCode:409});
});
test('replay validates same order snapshot',()=>{
 const order={total:180000,items:[{packageId:12,quantity:2,unitPrice:95000}]};
 assert.doesNotThrow(()=>assertReplay(order,quote));
 assert.throws(()=>assertReplay(order,{...quote,expectedPackageId:99}),{statusCode:409});
});
test('expiry cancels only new pending customer requests under row lock',async t=>{
 t.mock.method(Setting,'findAll',async()=>[]);
 const tx={LOCK:{UPDATE:'UPDATE'}},old=new Date('2020-01-01T00:00:00Z');
 const orders=[{id:1,userId:2,orderCode:'HPQ111',orderStatus:'pending',createdAt:old,async save(){}},{id:2,orderCode:'HPA222',orderStatus:'pending',createdAt:old,async save(){}},{id:3,orderCode:'HPQ333',orderStatus:'processing',createdAt:old,async save(){}}];
 t.mock.method(Notification,'create',async()=>({}));
 t.mock.method(Order,'findAll',async()=>orders);t.mock.method(sequelize,'transaction',async cb=>cb(tx));
 t.mock.method(Order,'findByPk',async(id,opts)=>{assert.equal(opts.lock,'UPDATE');return orders.find(x=>x.id===id);});
 t.mock.method(OrderItem,'findAll',async()=>[{packageId:1,quantity:2}]);
 t.mock.method(ProductPackage,'findByPk',async()=>({id:1,components:[]}));let stock=0;t.mock.method(ProductPackage,'increment',async(_,opts)=>{stock+=opts.by});
 assert.equal(await expireReservations(new Date('2026-12-10')),1);assert.equal(await expireReservations(new Date('2026-12-10')),0);assert.equal(stock,0);
});
test('fake image signatures are rejected',()=>{
 assert.equal(validateImageBuffer(Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]),'image/png'),false);
 assert.equal(validateImageBuffer(Buffer.from([255,216,255,217]),'image/jpeg'),false);
 assert.equal(validateImageBuffer(Buffer.from('RIFFxxxxWEBP'),'image/webp'),false);
});
test.after(async()=>{await sequelize.close();});

test('valid existing PNG and JPEG pass structural validation',async()=>{
 const png=await readFile(new URL('../../frontend/public/assets/logos/adobe.png',import.meta.url));
 const jpeg=await readFile(new URL('../../frontend/public/logo/chatgpt-logo.jpg',import.meta.url));
 assert.equal(validateImageBuffer(png,'image/png'),true);
 assert.equal(validateImageBuffer(jpeg,'image/jpeg'),true);
 assert.equal(validateImageBuffer(png.subarray(0,png.length-12),'image/png'),false);
});
