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
    zalo: safeContact(settings?.zalo_url, ZALO_CONTACT_URL),
    telegram: safeContact(settings?.telegram_url, TELEGRAM_CONTACT_URL),
  };
}
