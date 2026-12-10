import test from 'node:test';
import assert from 'node:assert/strict';
import { sendTelegram, orderTelegramText, supportTelegramText } from '../src/services/telegram.js';

test('Telegram sends plain text to configured admin', async () => {
  const text = orderTelegramText({orderCode:'HPQ123',total:69000,items:[{productName:'ChatGPT',packageName:'Plus',quantity:1}],customerEmail:'private@example.com'});
  assert.match(text, /HPQ123/);
  assert.match(text, /69\.000/);
  assert.doesNotMatch(text, /private@example/);
  const sent = await sendTelegram(text, { token:'123:fake-token',chatId:'123',fetcher:async (url, options) => {
    assert.equal(url, 'https://api.telegram.org/bot123:fake-token/sendMessage');
    assert.equal(options.method,'POST');
    assert.deepEqual(JSON.parse(options.body),{chat_id:'123',text});
    return {ok:true,json:async()=>({ok:true})};
  }});
  assert.equal(sent,true);
});
test('missing configuration and network failures do not throw', async t => {
  t.mock.method(console,'warn',()=>{});
  assert.equal(await sendTelegram('test',{token:'',chatId:'123',fetcher:()=>{throw Error('unexpected call');}}),false);
  assert.equal(await sendTelegram('test',{token:'123:fake',chatId:'123',fetcher:async()=>{throw Error('network');}}),false);
  assert.equal(await sendTelegram('test',{token:'123:fake',chatId:'123',fetcher:async()=>({ok:false})}),false);
  assert.match(supportTelegramText({id:42,message:'private'}),/#42/);
  assert.doesNotMatch(supportTelegramText({id:42,message:'private'}),/private/);
});
