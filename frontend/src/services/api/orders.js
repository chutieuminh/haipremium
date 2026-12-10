import { api, getAllPages } from './client';

export const ordersApi = {
  page: ({page=1,limit=8,query='',status='all',period='all',sort='newest'}={},options={}) => api.get('/orders/my-orders?'+new URLSearchParams({view:'history',page,limit,q:query,status,period,sort}), {auth:true,...options}),
  history: () => getAllPages('/orders/my-orders?limit=100', { auth: true }),
  detail: code => api.get('/orders/' + encodeURIComponent(code), { auth: true }),
  recover: id => api.get('/orders/requests/' + encodeURIComponent(id), { auth: true }),
  create: body => api.post('/orders', body, { auth: true }),
  validateCoupon: body => api.post('/coupons/validate', body, { auth: true }),
};
