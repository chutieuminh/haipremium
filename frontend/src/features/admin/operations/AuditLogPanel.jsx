import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { api } from '../../../services/api/client';
import { ADMIN_PERMISSION_MAP } from '../shared/permissions';
import { AdminDialog, AdminSearchInput, AdminStateBox } from '../shared/Shared';
import { ServerPagination } from '../shared/ServerPagination.jsx';

const ENTITY_OPTIONS = [
  ['all', 'Tất cả phân mục'],
  ['Order', 'Đơn hàng'],
  ['Product', 'Sản phẩm'],
  ['ProductPackage', 'Gói sản phẩm'],
  ['Coupon', 'Mã giảm giá'],
  ['User', 'Tài khoản / Admin'],
  ['Setting', 'Cài đặt & Khẩn cấp'],
];

const ENTITY_LABELS = {
  Order: 'Đơn hàng',
  Product: 'Sản phẩm',
  ProductPackage: 'Gói sản phẩm',
  Coupon: 'Mã giảm giá',
  User: 'Tài khoản',
  Setting: 'Cài đặt',
};

const ACTION_META = {
  SYSTEM_BACKUP_CREATED: { label: "Tạo bản sao lưu", tone: "security" },
  SYSTEM_BACKUP_FAILED: { label: "Sao lưu thất bại", tone: "danger" },
  SYSTEM_BACKUP_DOWNLOADED: { label: "Tải bản sao lưu", tone: "security" },
  SYSTEM_BACKUP_DECRYPTED: { label: "Giải mã bản sao lưu", tone: "security" },
  SYSTEM_BACKUP_DECRYPT_FAILED: { label: "Giải mã thất bại", tone: "danger" },
  SYSTEM_BACKUP_DELETED: { label: "Xóa bản sao lưu", tone: "danger" },
  SYSTEM_INTEGRATION_UPDATED: {label:"Cập nhật tích hợp",tone:"security"},
  TELEGRAM_RETRY_REQUESTED: {label:"Yêu cầu gửi lại Telegram",tone:"neutral"},
  AUTH_GOOGLE_FAILED: {label:"Xác thực Google thất bại",tone:"danger"},
  SYSTEM_INTEGRATION_TESTED: { label: "Kiểm tra kết nối", tone: "neutral" },
  ADMIN_2FA_ENABLED: { label: "Bật xác thực hai lớp", tone: "security" },
  ADMIN_2FA_DISABLED: { label: "Tắt xác thực hai lớp", tone: "warn" },
  AUTH_ADMIN_2FA_FAILED: { label: "Xác thực hai lớp thất bại", tone: "danger" },
  ORDER_CREATED: { label: 'Khách tạo đơn hàng', tone: 'create' },
  ORDER_CREATED_BY_ADMIN: { label: 'Tạo đơn hàng (Admin)', tone: 'create' },
  ORDER_UPDATED: { label: 'Cập nhật đơn hàng', tone: 'update' },
  ORDER_STATUS_CHANGED: { label: 'Đổi trạng thái đơn', tone: 'update' },
  ORDER_DELIVERED: { label: 'Bàn giao & hoàn thành đơn', tone: 'create' },
  ORDER_CANCELLED: { label: 'Hủy đơn hàng', tone: 'danger' },
  ORDER_TELEGRAM_RETRIED: { label: 'Gửi lại Telegram đơn hàng', tone: 'neutral' },
  PRODUCT_CREATED: { label: 'Thêm sản phẩm mới', tone: 'create' },
  PRODUCT_UPDATED: { label: 'Cập nhật sản phẩm', tone: 'update' },
  PRODUCT_DELETED: { label: 'Xóa mềm sản phẩm', tone: 'danger' },
  PACKAGE_CREATED: { label: 'Thêm gói sản phẩm', tone: 'create' },
  PACKAGE_UPDATED: { label: 'Cập nhật gói sản phẩm', tone: 'update' },
  PACKAGE_DELETED: { label: 'Xóa mềm gói sản phẩm', tone: 'danger' },
  COUPON_CREATED: { label: 'Tạo mã giảm giá', tone: 'create' },
  COUPON_UPDATED: { label: 'Cập nhật mã giảm giá', tone: 'update' },
  COUPON_DISABLED: { label: 'Tắt mã giảm giá', tone: 'warn' },
  USER_CREATED_BY_ADMIN: { label: 'Tạo tài khoản khách', tone: 'create' },
  USER_UPDATED_BY_ADMIN: { label: 'Cập nhật khách hàng', tone: 'update' },
  USER_STATUS_CHANGED: { label: 'Khóa / mở khách hàng', tone: 'warn' },
  USER_DELETED: { label: 'Xóa vĩnh viễn khách hàng', tone: 'danger' },
  SETTINGS_UPDATED: { label: 'Cập nhật cấu hình website', tone: 'update' },
  ADMIN_CREATED: { label: 'Tạo quản trị viên mới', tone: 'security' },
  ADMIN_PROMOTED: { label: 'Nâng cấp khách lên Admin', tone: 'security' },
  ADMIN_UPDATED: { label: 'Cập nhật phân quyền Admin', tone: 'security' },
  ADMIN_REVOKED: { label: 'Thu hồi quyền quản trị', tone: 'danger' },
  ADMIN_SESSIONS_REVOKED: { label: 'Thu hồi phiên khác (cá nhân)', tone: 'security' },
  ADMIN_SESSIONS_KICKED: { label: 'Đăng xuất khẩn cấp Admin', tone: 'warn' },
  ADMIN_SUBADMIN_SESSIONS_REVOKED_ALL: { label: 'Đá toàn bộ Admin phụ', tone: 'danger' },
  ADMIN_EMERGENCY_UPDATED: { label: 'Cập nhật công tắc khẩn cấp', tone: 'danger' },
  ADMIN_STEPUP_FAILED: { label: 'Nhập sai mật khẩu Step-Up', tone: 'danger' },
  AUTH_LOGIN: { label: 'Đăng nhập', tone: 'neutral' },
  AUTH_LOGIN_FAILED: { label: 'Đăng nhập thất bại', tone: 'warn' },
  AUTH_LOGIN_BLOCKED: { label: 'Đăng nhập tài khoản bị khóa', tone: 'danger' },
  AUTH_REGISTER: { label: 'Đăng ký tài khoản', tone: 'create' },
  AUTH_LOGOUT: { label: 'Đăng xuất', tone: 'neutral' },
  AUTH_PASSWORD_CHANGED: { label: 'Đổi mật khẩu', tone: 'security' },
  AUTH_PROFILE_UPDATED: { label: 'Cập nhật hồ sơ cá nhân', tone: 'update' },
  AUTH_GOOGLE_LOGIN: { label: 'Đăng nhập Google', tone: 'neutral' },
  AUTH_GOOGLE_REGISTER: { label: 'Đăng ký qua Google', tone: 'create' },
  AUTH_GOOGLE_LINKED: { label: 'Liên kết tài khoản Google', tone: 'security' },
};

const FIELD_LABELS = {
  name: 'Tên',
  slug: 'Đường dẫn (slug)',
  fullName: 'Họ và tên',
  email: 'Email',
  phone: 'Số điện thoại',
  role: 'Vai trò',
  status: 'Trạng thái',
  orderStatus: 'Trạng thái đơn',
  orderCode: 'Mã đơn hàng',
  customerName: 'Tên khách',
  customerEmail: 'Email khách',
  customerPhone: 'SĐT khách',
  basePrice: 'Giá bán',
  originalPrice: 'Giá gốc',
  salePrice: 'Giá bán gói',
  costPrice: 'Giá vốn gói',
  unitCostSnapshot: 'Giá vốn đơn',
  extraCost: 'Chi phí phát sinh',
  total: 'Tổng tiền',
  duration: 'Thời hạn',
  accountType: 'Loại tài khoản',
  warrantyDays: 'Số ngày bảo hành',
  warrantyMode: 'Chế độ bảo hành',
  sharedUsers: 'Số người dùng chung',
  isActive: 'Đang kích hoạt',
  isFeatured: 'Nổi bật',
  isBestSeller: 'Bán chạy',
  sortOrder: 'Thứ tự hiển thị',
  badge: 'Nhãn nổi bật',
  categoryId: 'Danh mục',
  logo: 'Ảnh logo',
  shortDescription: 'Mô tả ngắn',
  description: 'Mô tả chi tiết',
  components: 'Thành phần combo',
  code: 'Mã giảm giá',
  discountType: 'Loại giảm giá',
  discountValue: 'Giá trị giảm',
  minimumOrderValue: 'Đơn tối thiểu',
  maximumDiscount: 'Giảm tối đa',
  usageLimit: 'Giới hạn tổng lượt',
  usageLimitPerUser: 'Giới hạn mỗi khách',
  startDate: 'Ngày bắt đầu',
  endDate: 'Ngày kết thúc',
  note: 'Ghi chú khách',
  internalNote: 'Ghi chú nội bộ',
  adminReply: 'Phản hồi hỗ trợ',
  activatedAt: 'Ngày kích hoạt',
  expiresAt: 'Ngày hết hạn',
  warrantyExpiresAt: 'Hạn bảo hành',
  isSuperAdmin: 'Quyền Super Admin',
  adminPermissions: 'Danh sách quyền',
  passwordChanged: 'Đổi mật khẩu',
  googleLinked: 'Liên kết Google',
  maintenanceMode: 'Chế độ bảo trì',
  maintenanceActive: 'Bảo trì đang áp dụng',
  registrationLocked: 'Khóa đăng ký mới',
  maintenanceMessage: 'Thông báo bảo trì',
  maintenanceScheduleStart: 'Lịch bảo trì bắt đầu',
  maintenanceScheduleEnd: 'Lịch bảo trì kết thúc',
  ordersEnabled: 'Cho phép nhận đơn mới',
  site_name: 'Tên website',
  slogan: 'Khẩu hiệu (Slogan)',
  support_email: 'Email hỗ trợ',
  hotline: 'Hotline',
  zalo_url: 'Đường dẫn Zalo',
  telegram_url: 'Đường dẫn Telegram',
  warranty_policy: 'Chính sách bảo hành',
  revokedCount: 'Số phiên đã thu hồi',
  affectedAdmins: 'Số Admin phụ bị ảnh hưởng',
};

const MONEY_FIELDS = new Set([
  'basePrice', 'originalPrice', 'salePrice', 'costPrice',
  'unitCostSnapshot', 'extraCost', 'total', 'minimumOrderValue', 'maximumDiscount',
]);

const STATUS_LABELS = {
  active: 'Hoạt động',
  inactive: 'Đang ẩn',
  blocked: 'Đã khóa',
  pending: 'Chờ xác nhận',
  pending_payment: 'Chờ thanh toán',
  payment_review: 'Chờ duyệt thanh toán',
  paid: 'Đã thanh toán',
  processing: 'Đang xử lý',
  completed: 'Hoàn thành',
  cancelled: 'Đã hủy',
  refunded: 'Đã hoàn tiền',
  open: 'Mới mở',
  in_progress: 'Đang xử lý',
  resolved: 'Đã giải quyết',
  closed: 'Đã đóng',
  admin: 'Quản trị viên',
  customer: 'Khách hàng',
  PERCENTAGE: 'Phần trăm (%)',
  FIXED_AMOUNT: 'Số tiền cố định',
};

const formatDateTime = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
};

const formatMoney = (num) => `${Number(num).toLocaleString('vi-VN')}đ`;

const formatValue = (key, value) => {
  if (value === null || value === undefined || value === '') return 'Trống';
  if (key === 'passwordChanged') return value ? 'Đã đổi mật khẩu' : 'Không đổi';
  if (typeof value === 'boolean') return value ? 'Bật / Có' : 'Tắt / Không';
  if (key === 'adminPermissions' && Array.isArray(value)) {
    if (value.includes('*')) return 'Toàn quyền (*)';
    return value.map((k) => ADMIN_PERMISSION_MAP[k]?.label || k).join(', ') || 'Không có';
  }
  if (MONEY_FIELDS.has(key) && Number.isFinite(Number(value))) {
    return formatMoney(value);
  }
  if (typeof value === 'string' && STATUS_LABELS[value]) {
    return STATUS_LABELS[value];
  }
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) {
    return formatDateTime(value);
  }
  if (Array.isArray(value)) {
    return value.length ? `${value.length} mục` : 'Trống';
  }
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return '[Dữ liệu]';
    }
  }
  return String(value);
};

const extractDiffEntries = (metadata) => {
  if (!metadata || typeof metadata !== 'object') return [];
  const changes = metadata.changes;
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) return [];
  return Object.entries(changes).map(([field, diff]) => ({
    field,
    label: FIELD_LABELS[field] || field,
    from: formatValue(field, diff?.from),
    to: formatValue(field, diff?.to),
  }));
};

const extractSnapshotEntries = (metadata) => {
  if (!metadata || typeof metadata !== 'object') return [];
  const snap = metadata.snapshot;
  if (!snap || typeof snap !== 'object' || Array.isArray(snap)) return [];
  return Object.entries(snap).map(([field, val]) => ({
    field,
    label: FIELD_LABELS[field] || field,
    value: formatValue(field, val),
  }));
};

const extractExtraEntries = (metadata) => {
  if (!metadata || typeof metadata !== 'object') return [];
  const skip = new Set(['changes', 'snapshot', 'targetLabel', 'keys']);
  return Object.entries(metadata)
    .filter(([k, v]) => !skip.has(k) && v !== null && v !== undefined && v !== '')
    .map(([field, val]) => ({
      field,
      label: FIELD_LABELS[field] || field,
      value: formatValue(field, val),
    }));
};

const vnTodayIso = (offsetDays = 0) => {
  const now = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(now);
};

const csvCell = (raw) => {
  let str = String(raw ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  return `"${str.replace(/"/g, '""')}"`;
};

export function AuditLogPanel({
  refreshSignal = 0,
  onLoadingChange,
  defaultScope = 'admin',
  defaultQuery = '',
  defaultFrom = '',
  defaultTo = '',
  compactHeader = false,
  heading,
  description,
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlActorId = searchParams.get('actorId');
  const [scope, setScope] = useState(defaultScope);
  const [actorId, setActorId] = useState(() => (urlActorId && /^\d+$/.test(urlActorId) ? urlActorId : 'all'));
  const [entityType, setEntityType] = useState('all');
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [q, setQ] = useState(defaultQuery);
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (urlActorId && /^\d+$/.test(urlActorId) && urlActorId !== actorId) {
      setActorId(urlActorId);
      setPage(1);
    }
  }, [urlActorId]);

  const [rows, setRows] = useState([]);
  const [actors, setActors] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      setLoading(true);
      onLoadingChange?.(true);
      const params = new URLSearchParams({
        scope,
        page: String(page),
        limit: '25',
      });
      if (q.trim()) params.set('q', q.trim());
      if (actorId !== 'all') params.set('actorId', actorId);
      if (entityType !== 'all') params.set('entityType', entityType);
      if (from) params.set('from', from);
      if (to) params.set('to', to);

      api.get(`/admin/audit-logs?${params}`, { auth: true })
        .then((p) => {
          if (!live) return;
          setRows(p.data || []);
          setMeta(p.pagination || null);
          if (Array.isArray(p.pagination?.actors)) setActors(p.pagination.actors);
          setError('');
        })
        .catch((e) => {
          if (live) setError(e.message || 'Không thể tải nhật ký hoạt động.');
        })
        .finally(() => {
          if (live) {
            setLoading(false);
            onLoadingChange?.(false);
          }
        });
    }, 180);
    return () => {
      live = false;
      clearTimeout(t);
      onLoadingChange?.(false);
    };
  }, [scope, actorId, entityType, from, to, q, page, refreshSignal, reloadTick, onLoadingChange]);

  const hasFilters = actorId !== 'all' || entityType !== 'all' || Boolean(from) || Boolean(to) || Boolean(q.trim());
  const resetFilters = () => {
    setActorId('all');
    setEntityType('all');
    setFrom('');
    setTo('');
    setQ('');
    setPage(1);
    if (searchParams.has('actorId')) {
      const next = new URLSearchParams(searchParams);
      next.delete('actorId');
      setSearchParams(next, { replace: true });
    }
  };

  const todayIso = vnTodayIso(0);
  const weekAgoIso = vnTodayIso(-6);
  const monthAgoIso = vnTodayIso(-29);
  const activeDatePreset = !from && !to
    ? 'all'
    : from === todayIso && to === todayIso
      ? 'today'
      : from === weekAgoIso && to === todayIso
        ? '7d'
        : from === monthAgoIso && to === todayIso
          ? '30d'
          : 'custom';

  const applyDatePreset = (preset) => {
    setPage(1);
    if (preset === 'all') {
      setFrom('');
      setTo('');
    } else if (preset === 'today') {
      setFrom(todayIso);
      setTo(todayIso);
    } else if (preset === '7d') {
      setFrom(weekAgoIso);
      setTo(todayIso);
    } else if (preset === '30d') {
      setFrom(monthAgoIso);
      setTo(todayIso);
    }
  };

  const exportCsv = () => {
    if (!rows.length) return;
    const header = ['Thời gian', 'Người thực hiện', 'Email', 'Vai trò', 'Hành động', 'Mã hành động', 'Đối tượng', 'Chi tiết thay đổi', 'IP'];
    const lines = [header.map(csvCell).join(',')];
    for (const row of rows) {
      const actionInfo = ACTION_META[row.action] || { label: row.action };
      const entityLabel = `${ENTITY_LABELS[row.entityType] || row.entityType || 'Hệ thống'}${row.entityId ? ` #${row.entityId}` : ''}`;
      const diffs = extractDiffEntries(row.metadata);
      const snapshot = extractSnapshotEntries(row.metadata);
      const detailStr = diffs.length
        ? diffs.map((d) => `${d.label}: ${d.from} -> ${d.to}`).join(' | ')
        : snapshot.map((s) => `${s.label}: ${s.value}`).join(' | ');
      const roleStr = row.actor?.role === 'admin'
        ? (row.actor.isSuperAdmin ? 'Super Admin' : 'Admin phụ')
        : row.actor?.role === 'customer'
          ? 'Khách hàng'
          : 'Hệ thống';
      lines.push([
        formatDateTime(row.createdAt),
        row.actor?.fullName || 'Hệ thống',
        row.actor?.email || '',
        roleStr,
        actionInfo.label,
        row.action,
        entityLabel,
        detailStr,
        row.ipAddress || '',
      ].map(csvCell).join(','));
    }
    const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nhat-ky-hoat-dong-${todayIso}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section className="admin-panel hp-admin-panel hp-audit-panel">
      <div className={`admin-panel__head ${compactHeader ? 'hp-sa-card-head' : ''}`}>
        {compactHeader ? (
          <h2>Lịch sử thao tác{meta?.totalItems != null ? ` (${meta.totalItems})` : ''}</h2>
        ) : (
          <div>
            <h2>{heading || 'Nhật ký hoạt động quản trị'}</h2>
            <p>{description || 'Theo dõi chi tiết Admin nào đã thực hiện thao tác gì, vào lúc nào và dữ liệu nào đã bị thay đổi.'}</p>
          </div>
        )}
        <div className="hp-audit-head-actions">
          <div className="hp-admin-filters" role="group" aria-label="Phạm vi nhật ký">
            <button
              type="button"
              className={scope === 'admin' ? 'selected' : ''}
              onClick={() => { setScope('admin'); setPage(1); }}
            >
              Thao tác quản trị
            </button>
            <button
              type="button"
              className={scope === 'all' ? 'selected' : ''}
              onClick={() => { setScope('all'); setPage(1); }}
            >
              Toàn hệ thống
            </button>
          </div>
          <button
            type="button"
            className="ao-foot-btn hp-sa-outline-btn"
            disabled={rows.length === 0 || loading}
            onClick={exportCsv}
          >
            Xuất CSV
          </button>
        </div>
      </div>

      {/* Quick Date Range Pills */}
      <div className="hp-audit-quick-row">
        <div className="hp-admin-filters" role="group" aria-label="Lọc nhanh thời gian">
          {[
            ['all', 'Tất cả thời gian'],
            ['today', 'Hôm nay'],
            ['7d', '7 ngày qua'],
            ['30d', '30 ngày qua'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={activeDatePreset === key ? 'selected' : ''}
              onClick={() => applyDatePreset(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="hp-audit-date-range">
          <input
            type="date"
            aria-label="Từ ngày"
            value={from}
            max={to || undefined}
            onChange={(e) => { setFrom(e.target.value); setPage(1); }}
          />
          <span>→</span>
          <input
            type="date"
            aria-label="Đến ngày"
            value={to}
            min={from || undefined}
            onChange={(e) => { setTo(e.target.value); setPage(1); }}
          />
        </div>
      </div>

      {/* Filter Bar */}
      <div className="hp-audit-filters">
        <AdminSearchInput
          value={q}
          onChange={(value) => { setQ(value); setPage(1); }}
          placeholder="Tìm Admin, email, mã hành động, ID, IP..."
          ariaLabel="Tìm nhật ký hoạt động"
        />

        <label className="hp-audit-filter-field">
          <select
            aria-label="Lọc theo quản trị viên"
            value={actorId}
            onChange={(e) => { setActorId(e.target.value); setPage(1); }}
          >
            <option value="all">Tất cả quản trị viên</option>
            {actors.map((a) => (
              <option key={a.id} value={String(a.id)}>
                {a.fullName} ({a.isSuperAdmin ? 'Super Admin' : 'Admin phụ'})
              </option>
            ))}
          </select>
        </label>

        <label className="hp-audit-filter-field">
          <select
            aria-label="Lọc theo phân mục"
            value={entityType}
            onChange={(e) => { setEntityType(e.target.value); setPage(1); }}
          >
            {ENTITY_OPTIONS.map(([val, label]) => (
              <option key={val} value={val}>{label}</option>
            ))}
          </select>
        </label>

        {hasFilters && (
          <button type="button" className="ao-foot-btn" onClick={resetFilters}>
            Đặt lại
          </button>
        )}
      </div>

      {error && <AdminStateBox variant="error" message={error} actionLabel="Thử lại" onAction={() => setReloadTick((n) => n + 1)} />}

      {loading && rows.length === 0 ? (
        <AdminStateBox variant="loading" message="Đang tải nhật ký hoạt động..." />
      ) : rows.length === 0 ? (
        <AdminStateBox
          variant="empty"
          title="Không có bản ghi nhật ký phù hợp"
          message="Thử mở rộng khoảng thời gian hoặc thay đổi bộ lọc."
        />
      ) : (
        <div className="hp-admin-table-scroll">
          <table className="hp-admin-table hp-admin-table--responsive hp-audit-table">
            <thead>
              <tr>
                <th>Thời gian</th>
                <th>Người thực hiện</th>
                <th>Hành động</th>
                <th>Đối tượng</th>
                <th>Dữ liệu thay đổi</th>
                <th className="is-action-head">Chi tiết</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const actionInfo = ACTION_META[row.action] || { label: row.action, tone: 'neutral' };
                const entityLabel = ENTITY_LABELS[row.entityType] || row.entityType || 'Hệ thống';
                const targetLabel = row.metadata?.targetLabel || row.metadata?.orderCode || row.metadata?.email || '';
                const diffs = extractDiffEntries(row.metadata);
                const snapshot = extractSnapshotEntries(row.metadata);
                const extras = extractExtraEntries(row.metadata);
                const hasDetails = diffs.length > 0 || snapshot.length > 0 || extras.length > 0;

                return (
                  <tr key={row.id} className="hp-audit-row" onClick={() => setSelected(row)}>
                    <td data-label="Thời gian">
                      <div className="hp-audit-time">
                        <strong>{formatDateTime(row.createdAt)}</strong>
                        {row.ipAddress && <small>IP: {row.ipAddress}</small>}
                      </div>
                    </td>
                    <td data-label="Người thực hiện">
                      <div className="hp-audit-actor">
                        <strong>{row.actor?.fullName || row.actor?.email || 'Hệ thống'}</strong>
                        {row.actor?.email && <small>{row.actor.email}</small>}
                        {row.actor?.role === 'admin' && (
                          <span className={`hp-role-badge ${row.actor.isSuperAdmin ? 'hp-role-badge--super' : 'hp-role-badge--sub'}`}>

                            {row.actor.isSuperAdmin ? 'Super Admin' : 'Admin phụ'}
                          </span>
                        )}
                      </div>
                    </td>
                    <td data-label="Hành động">
                      <span className={`hp-audit-action hp-audit-action--${actionInfo.tone}`}>
                        {actionInfo.label}
                      </span>
                    </td>
                    <td data-label="Đối tượng">
                      <div>
                        <strong>{entityLabel}{row.entityId ? ` #${row.entityId}` : ''}</strong>
                        {targetLabel && <small>{targetLabel}</small>}
                      </div>
                    </td>
                    <td data-label="Dữ liệu thay đổi">
                      {diffs.length > 0 ? (
                        <div className="hp-audit-diff-preview">
                          {diffs.slice(0, 2).map((d) => (
                            <div key={d.field} className="hp-audit-diff-line">
                              <b>{d.label}:</b>
                              <span className="is-old">{d.from}</span>
                              <ArrowRight size={11} />
                              <span className="is-new">{d.to}</span>
                            </div>
                          ))}
                          {diffs.length > 2 && (
                            <small className="hp-admin-muted">+{diffs.length - 2} trường khác...</small>
                          )}
                        </div>
                      ) : snapshot.length > 0 ? (
                        <div className="hp-audit-diff-preview">
                          {snapshot.slice(0, 2).map((s) => (
                            <div key={s.field} className="hp-audit-diff-line">
                              <b>{s.label}:</b>
                              <span className="is-new">{s.value}</span>
                            </div>
                          ))}
                          {snapshot.length > 2 && (
                            <small className="hp-admin-muted">+{snapshot.length - 2} thông tin khác...</small>
                          )}
                        </div>
                      ) : extras.length > 0 ? (
                        <div className="hp-audit-diff-preview">
                          {extras.slice(0, 2).map((item) => (
                            <div key={item.field} className="hp-audit-diff-line">
                              <b>{item.label}:</b>
                              <span>{item.value}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="hp-admin-muted">—</span>
                      )}
                    </td>
                    <td className="is-action" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="ao-foot-btn"
                        aria-label={hasDetails ? 'Xem chi tiết thay đổi' : 'Xem thông tin nhật ký'}
                        onClick={() => setSelected(row)}
                      >
                        Chi tiết
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ServerPagination meta={meta} loading={loading} onPage={setPage} />

      {/* Audit Detail Modal */}
      {selected && (
        <AuditDetailModal
          row={selected}
          onClose={() => setSelected(null)}
        />
      )}
    </section>
  );
}

function AuditDetailModal({ row, onClose }) {
  const actionInfo = ACTION_META[row.action] || { label: row.action, tone: 'neutral' };
  const entityLabel = ENTITY_LABELS[row.entityType] || row.entityType || 'Hệ thống';
  const targetLabel = row.metadata?.targetLabel || row.metadata?.orderCode || row.metadata?.email || '';
  const diffs = extractDiffEntries(row.metadata);
  const snapshot = extractSnapshotEntries(row.metadata);
  const extras = extractExtraEntries(row.metadata);

  const headerContent = (
    <div className="ao-detail-modal__title">
      <div className="ao-detail-modal__code-row">
        <h2>{actionInfo.label}</h2>
        <span className={`hp-audit-action hp-audit-action--${actionInfo.tone}`}>
          {entityLabel}
        </span>
      </div>
      <p className="ap-detail-head__sub">
        {formatDateTime(row.createdAt)} · Mã thao tác: <code>{row.action}</code>
      </p>
    </div>
  );

  const footer = (
    <>
      <div className="ao-detail-footer__left" />
      <div className="ao-detail-footer__right">
        <button type="button" className="ao-foot-btn ao-foot-btn--primary" onClick={onClose}>
          Đóng
        </button>
      </div>
    </>
  );

  return (
    <AdminDialog
      ariaLabel={actionInfo.label}
      headerContent={headerContent}
      className="hp-audit-modal"
      onClose={onClose}
      footer={footer}
    >
      <div className="hp-audit-modal__body">
        <div className="hp-audit-meta-grid">
          <div>
            <span>Người thực hiện</span>
            <strong>{row.actor?.fullName || row.actor?.email || 'Hệ thống'}</strong>
            {row.actor?.email && <small>{row.actor.email}</small>}
          </div>
          <div>
            <span>Vai trò</span>
            <strong>
              {row.actor?.role === 'admin'
                ? (row.actor.isSuperAdmin ? 'Super Admin' : 'Admin phụ')
                : row.actor?.role === 'customer'
                  ? 'Khách hàng'
                  : 'Hệ thống'}
            </strong>
          </div>
          <div>
            <span>Đối tượng tác động</span>
            <strong>{entityLabel}{row.entityId ? ` #${row.entityId}` : ''}</strong>
            {targetLabel && <small>{targetLabel}</small>}
          </div>
          <div>
            <span>Địa chỉ IP</span>
            <strong>{row.ipAddress || '—'}</strong>
          </div>
        </div>

        {diffs.length > 0 && (
          <div className="hp-audit-detail-section">
            <h4>Chi tiết dữ liệu đã thay đổi ({diffs.length} trường)</h4>
            <div className="hp-admin-table-scroll">
              <table className="hp-admin-table hp-admin-table--responsive hp-audit-diff-table">
                <thead>
                  <tr>
                    <th>Trường dữ liệu</th>
                    <th>Trước khi sửa</th>
                    <th>Sau khi sửa</th>
                  </tr>
                </thead>
                <tbody>
                  {diffs.map((d) => (
                    <tr key={d.field}>
                      <td data-label="Trường dữ liệu"><strong>{d.label}</strong></td>
                      <td data-label="Trước khi sửa"><span className="hp-diff-chip is-old">{d.from}</span></td>
                      <td data-label="Sau khi sửa"><span className="hp-diff-chip is-new">{d.to}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {snapshot.length > 0 && (
          <div className="hp-audit-detail-section">
            <h4>Dữ liệu bản ghi</h4>
            <div className="hp-audit-kv-list">
              {snapshot.map((s) => (
                <div key={s.field} className="hp-admin-line">
                  <span>{s.label}</span>
                  <strong>{s.value}</strong>
                </div>
              ))}
            </div>
          </div>
        )}

        {extras.length > 0 && (
          <div className="hp-audit-detail-section">
            <h4>Thông tin bổ sung</h4>
            <div className="hp-audit-kv-list">
              {extras.map((item) => (
                <div key={item.field} className="hp-admin-line">
                  <span>{item.label}</span>
                  <strong>{item.value}</strong>
                </div>
              ))}
            </div>
          </div>
        )}

        {diffs.length === 0 && snapshot.length === 0 && extras.length === 0 && (
          <AdminStateBox variant="empty" message="Thao tác này không ghi nhận thay đổi trường dữ liệu chi tiết." compact />
        )}
      </div>
    </AdminDialog>
  );
}
