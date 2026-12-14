import { api, getAllPages } from './client';
import { getSessionVersion } from './session';

export const ORDER_HISTORY_REFRESH_MS = 60_000;
let historyCache;

function currentHistory(userId) {
  if (historyCache && historyCache.userId === userId && historyCache.sessionVersion === getSessionVersion()) {
    return historyCache;
  }
}

export function invalidateOrderHistory() {
  historyCache = undefined;
}

export function readOrderHistory(userId) {
  return currentHistory(userId)?.result;
}

function loadOrderHistory(userId, { force = false } = {}) {
  const cached = currentHistory(userId);
  if (cached?.pending) return cached.pending;
  if (!force && cached?.result && Date.now() - cached.loadedAt < ORDER_HISTORY_REFRESH_MS) {
    return Promise.resolve(cached.result);
  }

  const entry = cached || { userId, sessionVersion: getSessionVersion() };
  historyCache = entry;
  entry.pending = getAllPages('/orders/my-orders?limit=100', { auth: true })
    .then((result) => {
      entry.result = result;
      entry.loadedAt = Date.now();
      return result;
    })
    .finally(() => { entry.pending = undefined; });
  return entry.pending;
}

export const ordersApi = {
  page: ({page=1,limit=8,query='',status='all',period='all',sort='newest'}={},options={}) => api.get('/orders/my-orders?'+new URLSearchParams({view:'history',page,limit,q:query,status,period,sort}), {auth:true,...options}),
  history: loadOrderHistory,
  detail: code => api.get('/orders/' + encodeURIComponent(code), { auth: true }),
  recover: id => api.get('/orders/requests/' + encodeURIComponent(id), { auth: true }),
  create: body => api.post('/orders', body, { auth: true }),
  validateCoupon: body => api.post('/coupons/validate', body, { auth: true }),
};
