export const ZALO_CONTACT_URL = 'https://zalo.me/0382585350';
export const ZALO_GROUP_URL = 'https://zalo.me/g/gjmweq933';
export const TELEGRAM_CONTACT_URL = 'https://t.me/haiborravietnam';
export function safeContact(value, fallback) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' || url.protocol === 'http:') {
      if (url.hostname === 'zalo.me' && /^\/382585350\/?$/.test(url.pathname)) return ZALO_CONTACT_URL;
      return url.href;
    }
  } catch {
    // Missing or invalid settings use the default URL.
  }
  return fallback;
}

export function getSupportLinks(settings) {
  return {
    zalo: settings?.zalo_enabled==='false'?null:safeContact(settings?.zalo_url, ZALO_CONTACT_URL),
    group: settings?.zalo_group_enabled==='false'?null:safeContact(settings?.zalo_group_url,ZALO_GROUP_URL),
    telegram: settings?.telegram_enabled==='false'?null:safeContact(settings?.telegram_url, TELEGRAM_CONTACT_URL),
    phone:settings?.hotline_enabled!=='false'&&settings?.hotline?'tel:'+settings.hotline.replace(/[^+0-9]/g,''):null,
    email:settings?.email_enabled!=='false'&&settings?.support_email?'mailto:'+settings.support_email:null,
  };
}
