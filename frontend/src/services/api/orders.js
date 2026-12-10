import { api, getAllPages } from './client';

export const ordersApi = {
  history: () => getAllPages('/orders/my-orders?limit=100', { auth: true }),
  detail: code => api.get('/orders/' + encodeURIComponent(code), { auth: true }),
  recover: id => api.get('/orders/requests/' + encodeURIComponent(id), { auth: true }),
  create: body => api.post('/orders', body, { auth: true }),
  validateCoupon: body => api.post('/coupons/validate', body, { auth: true }),
};
