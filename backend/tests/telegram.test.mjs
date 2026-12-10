import test from 'node:test';
import assert from 'node:assert/strict';
import { sendTelegram, orderTelegramText, supportTelegramText, telegramAdminUrl } from '../src/services/telegram.js';

test('Telegram sends formatted order details to configured admin', async () => {
  const text = orderTelegramText({orderCode:'HPQ123',total:69000,items:[{productName:'ChatGPT',packageName:'Plus',quantity:1}],customerName:'Nguyen & <A>',customerPhone:'0912345678',customerEmail:'private@example.com',note:'<b>test</b>',createdAt:'2026-12-10T16:30:00Z'});
  assert.match(text, /HPQ123/);
  assert.match(text, /69\.000/);
  assert.match(text, /private@example/);
  assert.match(text, /0912345678/);
  assert.match(text, /Nguyen &amp; &lt;A&gt;/);
  assert.match(text, /&lt;b&gt;test&lt;\/b&gt;/);
  assert.match(text, /23:30 - 10\/12\/2026/);
  const adminUrl = telegramAdminUrl('https://shop.example.com/');
  assert.equal(adminUrl, 'https://shop.example.com/admin');
  assert.equal(telegramAdminUrl('http://localhost:5173'), undefined);
  const sent = await sendTelegram(text, { token:'123:fake-token',chatId:'123',html:true,adminUrl,fetcher:async (url, options) => {
    assert.equal(url, 'https://api.telegram.org/bot123:fake-token/sendMessage');
    assert.equal(options.method,'POST');
    const payload = JSON.parse(options.body);
    assert.equal(payload.chat_id,'123');
    assert.equal(payload.text,text);
    assert.equal(payload.parse_mode,'HTML');
    assert.equal(payload.reply_markup.inline_keyboard[0][0].url,adminUrl);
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
