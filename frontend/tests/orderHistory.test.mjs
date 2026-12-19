import test from 'node:test';
import assert from 'node:assert/strict';
import {orderState,orderLabel,summarizeOrders,buildOrderSupportMessage} from "../src/features/orders/orderHistory.js";
const orders=[{id:1,orderCode:'HP001',orderStatus:'pending_payment',createdAt:'2026-12-09T18:00:00Z',total:100,items:[{productName:'Tài khoản riêng',packageName:'ChatGPT Plus'}]},{id:2,orderCode:'HP002',orderStatus:'completed',createdAt:'2026-12-01T00:00:00Z',total:300,items:[{productName:'Canva Pro'}]},{id:3,orderCode:'HP003',orderStatus:'refunded',createdAt:'2026-11-01T00:00:00Z',total:500,items:[]}];
test('historical order statuses normalize and totals count only completed orders',()=>{assert.equal(orderState('paid'),'processing');assert.equal(orderState('payment_review'),'pending');assert.equal(orderState('refunded'),'cancelled');assert.equal(orderState('unexpected'),'unknown');assert.equal(orderLabel(orders[2]),'Đã đóng');assert.deepEqual(summarizeOrders(orders),{counts:{all:3,pending:1,processing:0,completed:1,cancelled:1},spent:300});});

test('Zalo support message uses the order code and package names, including historical orders', () => {
  const order = {
    orderCode: 'HP001',
    customerEmail: 'customer@example.com',
    customerPhone: '0900000000',
    items: [
      { productName: 'ChatGPT Plus', packageName: 'Gói 1 tháng' },
      { productName: 'Canva Pro' },
    ],
  };
  assert.equal(buildOrderSupportMessage(order), [
    'Chào Hải Premium, mình cần hỗ trợ đơn HP001.',
    'Sản phẩm: ChatGPT Plus — Gói 1 tháng; Canva Pro.',
    'Vấn đề mình gặp là: …',
  ].join('\n'));
  assert.equal(buildOrderSupportMessage({ orderCode: 'HP003' }), [
    'Chào Hải Premium, mình cần hỗ trợ đơn HP003.',
    'Vấn đề mình gặp là: …',
  ].join('\n'));
});
