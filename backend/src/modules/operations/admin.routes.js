import { asyncHandler } from '../../common/http.js';
import { getServices,getCustomerOverview,getAlerts,getAdminSessions,revokeAdminSessions,getFinance,exportFinance } from './admin.controller.js';
export default function register(router){
 router.get('/services',asyncHandler(getServices));
 router.get('/users/:id/overview',asyncHandler(getCustomerOverview));
 router.get('/alerts',asyncHandler(getAlerts));
 router.get('/sessions',asyncHandler(getAdminSessions));
 router.post('/sessions/revoke-others',asyncHandler(revokeAdminSessions));
 router.get('/finance',asyncHandler(getFinance));
 router.get('/finance/export',asyncHandler(exportFinance));
}
