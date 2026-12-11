import test from 'node:test';
import assert from 'node:assert/strict';
import admin from '../src/routes/admin.js';
import user from '../src/routes/user.js';

const contract = router => router.stack.filter(layer => layer.route).flatMap(({ route }) =>
  Object.keys(route.methods).map(method => method.toUpperCase() + ' ' + route.path));

test('admin route order and HTTP methods remain stable', () => {
  assert.deepEqual(contract(admin), [
    'GET /dashboard',
    'GET /categories', 'GET /products', 'POST /products', 'PUT /products/:id', 'DELETE /products/:id',
    'GET /packages', 'POST /packages', 'PUT /packages/:id', 'DELETE /packages/:id',
    'GET /orders', 'POST /orders', 'GET /orders/:id', 'PUT /orders/:id', 'PUT /orders/:id/status', 'POST /orders/:id/deliver', 'POST /orders/:id/retry-telegram', 'DELETE /orders/:id',
    'GET /users', 'POST /users', 'PUT /users/:id', 'PUT /users/:id/status', 'DELETE /users/:id',
    'GET /coupons', 'POST /coupons', 'PUT /coupons/:id', 'DELETE /coupons/:id',
    'GET /support-requests', 'PUT /support-requests/:id',
    'GET /settings', 'POST /settings/image', 'PUT /settings', 'GET /audit-logs',
    'GET /services','GET /users/:id/overview','GET /alerts','GET /sessions','POST /sessions/revoke-others','GET /finance','GET /finance/export',
    'GET /admins/sessions','POST /admins/sessions/revoke-all','GET /admins','POST /admins','PUT /admins/:id','POST /admins/:id/revoke-sessions','DELETE /admins/:id','GET /emergency','PUT /emergency',
    'GET /security/2fa','POST /security/2fa/setup','POST /security/2fa/enable','POST /security/2fa/disable',
    'GET /system/health','GET /system/backups','POST /system/backups','POST /system/backups/:filename/download','POST /system/backups/:filename/decrypt','DELETE /system/backups/:filename','GET /system/integrations','PUT /system/integrations/:provider','POST /system/integrations/telegram/send-test','POST /system/integrations/telegram/retry/:id','POST /system/integrations/:provider/test',
  ]);
});
test('customer route order and HTTP methods remain stable', () => {
  assert.deepEqual(contract(user), [
    'GET /cart', 'POST /cart/items', 'PUT /cart/items/:id', 'DELETE /cart/items/:id', 'DELETE /cart',
    'POST /coupons/validate',
    'POST /orders', 'GET /orders/requests/:requestId', 'GET /orders/my-orders', 'PATCH /orders/:orderCode/cancel', 'GET /orders/:orderCode', 'GET /orders/:orderCode/deliveries',
    'GET /support-requests', 'POST /support-requests', 'GET /support-requests/:id/attachments/:attachmentId', 'PATCH /support-requests/:id/close',
  ]);
});
