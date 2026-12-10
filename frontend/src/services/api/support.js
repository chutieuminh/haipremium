import { api, getAllPages } from './client';

export const supportApi = {
  list: () => getAllPages('/support-requests?limit=100', { auth: true }),
  create: (body, signal) => api.post('/support-requests', body, { auth: true, signal }),
};
