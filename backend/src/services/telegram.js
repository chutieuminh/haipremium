// Optional admin alerts. Never log the token, request URL or customer secrets.
export async function sendTelegram(text, { token = process.env.TELEGRAM_BOT_TOKEN, chatId = process.env.TELEGRAM_CHAT_ID, fetcher = globalThis.fetch } = {}) {
  if (!token || !chatId) return false;
  try {
    const response = await fetcher(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }),
      signal: AbortSignal.timeout(5000),
    });
    if (response.ok && (await response.json()).ok) return true;
    console.warn('[Telegram] Admin notification rejected.');
  } catch {
    console.warn('[Telegram] Admin notification unavailable.');
  }
  return false;
}

export function orderTelegramText(order) {
  const items = (order.items || []).map(item => `• ${item.productName} - ${item.packageName} × ${item.quantity}`).join('\n');
  return [`🛒 HẢI PREMIUM — ĐƠN HÀNG MỚI`, `Mã đơn: ${order.orderCode}`, items,
    `Tổng tiền: ${Number(order.total).toLocaleString('vi-VN')} đ`,
    'Trạng thái: Chờ xử lý', 'Vào trang quản trị để xem chi tiết.'].filter(Boolean).join('\n');
}

export function supportTelegramText(request) {
  return [`💬 HẢI PREMIUM — YÊU CẦU HỖ TRỢ MỚI`, `Mã yêu cầu: #${request.id}`,
    'Vào trang quản trị để xem nội dung và phản hồi.'].join('\n');
}
