import test from 'node:test';
import assert from 'node:assert/strict';
import { canAccessAdminTab, getFirstAllowedTab } from '../src/features/admin/shared/permissions.js';

test('website settings require explicit permission, own security remains available to every admin', () => {
  const staff = { role: 'admin', isSuperAdmin: false, adminPermissions: ['orders'] };
  const websiteAdmin = { ...staff, adminPermissions: ['settings'] };
  const superAdmin = { role: 'admin', isSuperAdmin: true, adminPermissions: null };
  const customer = { role: 'customer' };
  assert.equal(canAccessAdminTab(staff, 'Cấu hình website'), false);
  assert.equal(canAccessAdminTab(staff, 'Bảo mật'), true);
  assert.equal(canAccessAdminTab(websiteAdmin, 'Cấu hình website'), true);
  assert.equal(canAccessAdminTab(websiteAdmin, 'Phân quyền'), false);
  assert.equal(canAccessAdminTab(superAdmin, 'Cấu hình website'), true);
  assert.equal(canAccessAdminTab(superAdmin, 'Bảo mật'), true);
  assert.equal(canAccessAdminTab(customer, 'Cấu hình website'), false);
  assert.equal(canAccessAdminTab(customer, 'Bảo mật'), false);
  assert.equal(getFirstAllowedTab(websiteAdmin), 'Cấu hình website');
});

test('system management tabs remain exclusive to Super Admin', () => {
  const sub={role:'admin',isSuperAdmin:false,adminPermissions:['settings','audit']};
  const owner={role:'admin',isSuperAdmin:true,adminPermissions:null};
  for(const tab of ['Tình trạng hệ thống','Sao lưu dữ liệu','Tích hợp']){
    assert.equal(canAccessAdminTab(sub,tab),false);
    assert.equal(canAccessAdminTab(owner,tab),true);
  }
});
