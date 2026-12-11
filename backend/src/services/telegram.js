// Optional admin alerts. Never log the token, request URL or customer secrets.
export async function sendTelegram(text, { token = process.env.TELEGRAM_BOT_TOKEN, chatId = process.env.TELEGRAM_CHAT_ID, fetcher = globalThis.fetch, html = false, adminUrl, onResult } = {}) {
  const report = result => { try { onResult?.(result); } catch {} };
  token = token?.trim();
  chatId = chatId?.trim();
  if (!token || !chatId) {
    console.warn('[Telegram] Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID.');
    report({reason:'missing_config'});
    return false;
  }
  if (!/^\d+:[\w-]+$/.test(token) || !/^-?\d+$/.test(chatId)) {
    console.warn('[Telegram] Invalid token or chat ID format.');
    report({reason:'invalid_config'});
    return false;
  }
  try {
    const response = await fetcher(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId, text,
        ...(html ? { parse_mode: 'HTML' } : {}),
        ...(adminUrl ? { reply_markup: { inline_keyboard: [[{ text: '📋 Mở trang quản trị', url: adminUrl }]] } } : {}),
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (response.ok && (await response.json()).ok) {
      report({reason:'sent'});
      console.info('[Telegram] Admin notification sent.');
      return true;
    }
    report({reason:'rejected',statusCode:response.status});
    console.warn(`[Telegram] Admin notification rejected (HTTP ${response.status ?? 'unknown'}).`);
  } catch (error) {
    const code = error?.cause?.code;
    const reason = error?.name === 'TimeoutError' ? 'timeout' :
      ['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT'].includes(code) ? code : 'network error';
    report({reason:reason==='timeout'?'timeout':'network'});
    console.warn(`[Telegram] Admin notification unavailable (${reason}).`);
  }
  return false;
}

const safe = (value, limit = 180) => {
  const plain = String(value ?? '').replace(/\s+/g, ' ').trim() || 'Không có';
  const chars = Array.from(plain);
  const short = chars.length > limit ? chars.slice(0, limit).join('') + '…' : plain;
  return short.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
};

export function telegramAdminUrl(frontendUrl = process.env.FRONTEND_URL) {
  try {
    const url = new URL(frontendUrl);
    if (url.protocol !== 'https:') return undefined;
    return new URL('/admin', url).href;
  } catch { return undefined; }
}

export function orderTelegramText(order, heading = "") {
  const items = (order.items || []).slice(0, 5).flatMap(item => [
    `<b>Sản phẩm:</b> ${safe(item.productName, 120)}`,
    `<b>Gói:</b> ${safe(item.packageName, 180)}`,
    `<b>Số lượng:</b> ${safe(item.quantity, 10)}`,
  ]);
  if ((order.items || []).length > 5) items.push('… Xem thêm sản phẩm trong trang quản trị.');
  const date = new Date(order.createdAt || Date.now());
  const validDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const time = validDate.toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const day = validDate.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' });
  return [
    heading ? `<b>${safe(heading,120)}</b>` : '<b>HẢI PREMIUM - ĐƠN HÀNG MỚI</b>',
    '━━━━━━━━━━━━━━━',
    `<b>Mã đơn:</b> ${safe(order.orderCode, 40)}`,
    ...(order.renewalOrderCode ? [`<b>Gia hạn từ đơn:</b> ${safe(order.renewalOrderCode, 40)}`] : []),
    `<b>Khách hàng:</b> ${safe(order.customerName, 120)}`,
    `<b>SĐT:</b> ${safe(order.customerPhone, 30)}`,
    `<b>Email:</b> ${safe(order.customerEmail, 190)}`,
    '━━━━━━━━━━━━━━━',
    ...items,
    `<b>Tổng tiền:</b> ${Number(order.total).toLocaleString('vi-VN')} ₫`,
    `<b>Ghi chú:</b> ${safe(order.note, 240)}`,
    '<b>Trạng thái:</b> 🟡 Chờ xử lý',
    `🕒 ${time} - ${day}`,
  ].join('\n');
}

export function supportTelegramText(request, heading = "") {
  return [heading || `HẢI PREMIUM - YÊU CẦU HỖ TRỢ MỚI`, `Mã yêu cầu: #${request.id}`,
    'Vào trang quản trị để xem nội dung và phản hồi.'].join('\n');
}
