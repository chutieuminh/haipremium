export const ZALO_CONTACT_URL = 'https://zalo.me/382585350';
export const ZALO_GROUP_URL = 'https://zalo.me/g/gjmweq933';
export function safeContact(value, fallback) { try { const url = new URL(value); if (url.protocol === 'https:' || url.protocol === 'http:') return url.href; } catch {} return fallback; }
export const FACEBOOK_CONTACT_URL = 'https://www.facebook.com/tranngochai.premiums';
