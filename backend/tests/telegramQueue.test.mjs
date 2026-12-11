import test from 'node:test';
import assert from 'node:assert/strict';
import { Order, Setting, AuditLog } from '../src/models.js';
import { flushTelegramOrders, nextTelegramAttempt } from '../src/services/telegramOrderQueue.js';

test('telegram queue claims work and retries failure before marking success', async t => {
  const previous = [process.env.TELEGRAM_BOT_TOKEN, process.env.TELEGRAM_CHAT_ID];
  process.env.TELEGRAM_BOT_TOKEN = '123:test';
  process.env.TELEGRAM_CHAT_ID = '123';
  t.after(() => ['TELEGRAM_BOT_TOKEN','TELEGRAM_CHAT_ID'].forEach((key,i) => {
    if (previous[i] == null) delete process.env[key]; else process.env[key] = previous[i];
  }));
  t.mock.method(Setting,'findAll',async()=>[]);
  t.mock.method(AuditLog,'create',async()=>({}));
  let attempts = 0, updates = [], claim = true;
  t.mock.method(Order, 'findAll', async () => [{ id: 5, telegramAttempts: attempts }]);
  t.mock.method(Order, 'findByPk', async () => ({orderCode:'HP1', total:100, items:[]}));
  t.mock.method(Order, 'update', async (data, opts) => {
    assert.equal(opts.where.id, 5);
    updates.push(data);
    if ('telegramAttempts' in data) {
      if (!claim) return [0];
      attempts = data.telegramAttempts;
    }
    return [1];
  });
  await flushTelegramOrders({ send: async () => false });
  assert.equal(attempts, 1);
  assert.ok(updates.at(-1).telegramNextAttemptAt > new Date());
  await flushTelegramOrders({ send: async () => true });
  assert.equal(attempts, 2);
  assert.equal(updates.at(-1).telegramPending, false);
  claim = false;
  await flushTelegramOrders({ send: async () => assert.fail('unclaimed work was sent') });
  assert.equal(nextTelegramAttempt(100, new Date(0)).getTime(), 3600000);
});

test('disabled Telegram notification categories pause the queue',async t=>{
  const previous=[process.env.TELEGRAM_BOT_TOKEN,process.env.TELEGRAM_CHAT_ID];
  process.env.TELEGRAM_BOT_TOKEN='123:test';process.env.TELEGRAM_CHAT_ID='123';
  t.after(()=>['TELEGRAM_BOT_TOKEN','TELEGRAM_CHAT_ID'].forEach((k,i)=>previous[i]==null?delete process.env[k]:process.env[k]=previous[i]));
  t.mock.method(Setting,'findAll',async()=>[{key:'integration_telegram',value:JSON.stringify({orders:false,renewals:false,support:true,heading:''})}]);
  t.mock.method(Order,'findAll',async()=>assert.fail('disabled queue queried'));
  await flushTelegramOrders({send:async()=>assert.fail('disabled message sent')});
});

test('support Telegram queue retries failed delivery and never sends unclaimed work',async t=>{
  const {SupportRequest}=await import('../src/models.js');
  const {flushTelegramSupport}=await import('../src/services/telegramSupportQueue.js');
  const previous=[process.env.TELEGRAM_BOT_TOKEN,process.env.TELEGRAM_CHAT_ID];
  process.env.TELEGRAM_BOT_TOKEN='123:test';process.env.TELEGRAM_CHAT_ID='123';
  t.after(()=>['TELEGRAM_BOT_TOKEN','TELEGRAM_CHAT_ID'].forEach((k,i)=>previous[i]==null?delete process.env[k]:process.env[k]=previous[i]));
  t.mock.method(Setting,'findAll',async()=>[]);
  t.mock.method(AuditLog,'create',async()=>({}));
  let attempts=0,claim=true,updates=[];
  t.mock.method(SupportRequest,'findAll',async()=>[{id:42,telegramAttempts:attempts}]);
  t.mock.method(SupportRequest,'update',async data=>{updates.push(data);if('telegramAttempts'in data){if(!claim)return [0];attempts=data.telegramAttempts;}return [1];});
  await flushTelegramSupport({send:async text=>{assert.match(text,/#42/);return false;}});
  assert.ok(updates.at(-1).telegramNextAttemptAt>new Date());
  await flushTelegramSupport({send:async()=>true});
  assert.equal(updates.at(-1).telegramPending,false);
  claim=false;await flushTelegramSupport({send:async()=>assert.fail('unclaimed support sent')});
});
