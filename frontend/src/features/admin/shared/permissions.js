export const ADMIN_PERMISSIONS = [
  { key: 'dashboard', label: 'Tổng quan', desc: 'Xem chỉ số tổng hợp & biểu đồ doanh thu' },
  { key: 'orders', label: 'Đơn hàng', desc: 'Tạo, duyệt, bàn giao & hủy đơn hàng' },
  { key: 'services', label: 'Dịch vụ & gia hạn', desc: 'Theo dõi hạn dùng & cập nhật thời hạn' },
  { key: 'finance', label: 'Báo cáo lợi nhuận', desc: 'Xem doanh thu, giá vốn, lợi nhuận & xuất CSV' },
  { key: 'products', label: 'Sản phẩm', desc: 'Thêm, sửa, ẩn/hiện & xóa sản phẩm' },
  { key: 'packages', label: 'Gói sản phẩm', desc: 'Quản lý giá bán, giá vốn, bảo hành & combo' },
  { key: 'coupons', label: 'Mã giảm giá', desc: 'Tạo, sửa & bật/tắt mã khuyến mãi' },
  { key: 'users', label: 'Khách hàng', desc: 'Xem hồ sơ, sửa, khóa & xóa khách hàng' },
  { key: 'settings', label: 'Cấu hình website & thông báo', desc: 'Chỉnh thương hiệu, nội dung cửa hàng và popup thông báo' },
  { key: 'audit', label: 'Nhật ký hoạt động', desc: 'Xem lịch sử thao tác quản trị hệ thống' },
];

export const ADMIN_PERMISSION_MAP = Object.fromEntries(
  ADMIN_PERMISSIONS.map((item) => [item.key, item]),
);

export const ADMIN_ROLE_PRESETS = [
  {
    key: 'super',
    label: 'Super Admin (Toàn quyền)',
    isSuperAdmin: true,
    permissions: ADMIN_PERMISSIONS.map((item) => item.key),
  },
  {
    key: 'ops',
    label: 'Vận hành đơn & dịch vụ',
    isSuperAdmin: false,
    permissions: ['dashboard', 'orders', 'services'],
  },
  {
    key: 'catalog',
    label: 'Sản phẩm & ưu đãi',
    isSuperAdmin: false,
    permissions: ['products', 'packages', 'coupons'],
  },
];

export const TAB_PERMISSIONS = {
  'Tổng quan': 'dashboard',
  'Báo cáo': 'finance',
  'Đơn hàng': 'orders',
  'Dịch vụ & gia hạn': 'services',
  'Sản phẩm': 'products',
  'Gói sản phẩm': 'packages',
  'Mã giảm giá': 'coupons',
  'Khách hàng': 'users',
  'Cấu hình website': 'settings',
  'Thông báo cửa hàng': 'settings',
  'Bảo mật': null,
  'Tình trạng hệ thống': '__super_admin__',
  'Sao lưu dữ liệu': '__super_admin__',
  'Tích hợp': '__super_admin__',
  'Phân quyền': '__super_admin__',
  'Phiên đăng nhập': '__super_admin__',
  'Công tắc khẩn cấp': '__super_admin__',
  'Nhật ký hoạt động': '__super_admin__',
};

export const TAB_ORDER = [
  'Tổng quan',
  'Đơn hàng',
  'Dịch vụ & gia hạn',
  'Báo cáo',
  'Sản phẩm',
  'Gói sản phẩm',
  'Mã giảm giá',
  'Khách hàng',
  'Cấu hình website',
  'Thông báo cửa hàng',
  'Bảo mật',
  'Tình trạng hệ thống',
  'Sao lưu dữ liệu',
  'Tích hợp',
  'Phân quyền',
  'Phiên đăng nhập',
  'Công tắc khẩn cấp',
  'Nhật ký hoạt động',
];

export const isSuperAdminUser = (user) => {
  if (!user || user.role !== 'admin') return false;
  if (user.isSuperAdmin === true) return true;
  if (user.isSuperAdmin === false) return false;
  return false;
};

export const hasAdminPermission = (user, permission) => {
  if (!user || user.role !== 'admin') return false;
  if (!permission) return true;
  if (isSuperAdminUser(user)) return true;
  if (permission === '__super_admin__') return false;
  return Array.isArray(user.adminPermissions) && user.adminPermissions.includes(permission);
};

export const canAccessAdminTab = (user, label) => {
  if (!user || user.role !== 'admin') return false;
  if (!Object.hasOwn(TAB_PERMISSIONS, label)) return false;
  return hasAdminPermission(user, TAB_PERMISSIONS[label]);
};

export const getFirstAllowedTab = (user) =>
  TAB_ORDER.find((label) => canAccessAdminTab(user, label)) || 'Bảo mật';
