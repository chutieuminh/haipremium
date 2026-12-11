import { asyncHandler } from '../../common/http.js';
import { requirePermission } from '../../common/permissions.js';
import { getServices,getCustomerOverview,getAlerts,getAdminSessions,revokeAdminSessions,getFinance,exportFinance } from './admin.controller.js';
export default function register(router){
 router.get('/services',requirePermission('services'),asyncHandler(getServices));
 router.get('/users/:id/overview',requirePermission('users'),asyncHandler(getCustomerOverview));
 router.get('/alerts',asyncHandler(getAlerts));
 router.get('/sessions',asyncHandler(getAdminSessions));
 router.post('/sessions/revoke-others',asyncHandler(revokeAdminSessions));
 router.get('/finance',requirePermission('finance'),asyncHandler(getFinance));
 router.get('/finance/export',requirePermission('finance'),asyncHandler(exportFinance));
}
