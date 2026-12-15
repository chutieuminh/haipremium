import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Eye, EyeOff, MoreHorizontal } from 'lucide-react';
import { api, updateSessionUser } from '../../../services/api/client';
import { useAuth } from '../../auth/AuthContext';
import { extractApiError, isValidEmail, isValidPhone, normalizePhone, utf8ByteLength } from '../../auth/authValidation';
import { formatServiceDate } from '../../services/serviceRecords';

import { AdminActionMenu, AdminCrudModal, AdminDialog, AdminSearchInput, AdminStateBox, Field } from '../shared/Shared';
import { StepUpPasswordModal } from '../shared/StepUpPasswordModal';
import { AuditLogPanel } from './AuditLogPanel';
import {
  ADMIN_PERMISSIONS,
  ADMIN_PERMISSION_MAP,
  ADMIN_ROLE_PRESETS,
} from '../shared/permissions';

const EMPTY_FORM = {
  mode: 'create', // 'create' | 'promote' | 'edit'
  id: null,
  originalIsSuperAdmin: false,
  promoteUserId: '',
  fullName: '',
  email: '',
  phone: '',
  password: '',
  status: 'active',
  isSuperAdmin: false,
  adminPermissions: ['dashboard', 'orders', 'services'],
};

const DEFAULT_EMERGENCY = {
  maintenanceMode: false,
  maintenanceActive: false,
  maintenanceMessage: '',
  registrationLocked: false,
  ordersEnabled: true,
  maintenanceScheduleStart: '',
  maintenanceScheduleEnd: '',
  maintenanceSchedulePending: false,
};

const MAINTENANCE_PRESETS = [
  {
    label: 'Nâng cấp 15 phút',
    text: 'Hệ thống đang nâng cấp máy chủ trong khoảng 15 phút. Dữ liệu và đơn hàng của bạn luôn an toàn, vui lòng quay lại sau ít phút.',
  },
  {
    label: 'Bảo trì định kỳ',
    text: 'Hệ thống đang bảo trì định kỳ để tối ưu tốc độ dịch vụ. Nếu cần hỗ trợ gấp, vui lòng nhắn trực tiếp qua Zalo hoặc Telegram.',
  },
  {
    label: 'Kiểm tra sự cố',
    text: 'Hệ thống đang tạm dừng để kiểm tra và khắc phục sự cố kỹ thuật. Mọi đơn hàng và tài khoản đều được bảo toàn.',
  },
];

const PERMISSION_GROUPS = [
  { label: 'Vận hành', keys: ['dashboard', 'orders', 'services'] },
  { label: 'Sản phẩm & Doanh thu', keys: ['products', 'packages', 'coupons', 'finance'] },
  { label: 'Khách hàng & Hệ thống', keys: ['users', 'settings', 'audit'] },
];

const VALID_SECTIONS = new Set(['admins', 'sessions', 'emergency', 'audit']);

export function AdminsAdmin({ forcedSection = null, notify, refreshSignal = 0, onLoadingChange, currentUser, reloadContent }) {
  const { logout, openAuthModal } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialSection = forcedSection || (VALID_SECTIONS.has(searchParams.get('section'))
    ? searchParams.get('section')
    : 'admins');
  const [internalSection, setInternalSection] = useState(initialSection);
  const section = forcedSection || internalSection;
  const setSection = setInternalSection;
  const [roleFilter, setRoleFilter] = useState('all');

  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({ total: 0, superAdmins: 0, subAdmins: 0, blocked: 0 });
  const [sessionRows, setSessionRows] = useState([]);
  const [sessionSummary, setSessionSummary] = useState({ totalActiveSessions: 0, subAdminSessions: 0, activeSubAdmins: 0 });
  const [emergency, setEmergency] = useState(DEFAULT_EMERGENCY);
  const [emergencyDraft, setEmergencyDraft] = useState(DEFAULT_EMERGENCY);
  const [emergencyClock, setEmergencyClock] = useState(Date.now());

  const [loading, setLoading] = useState(true);
  const [availability, setAvailability] = useState({ admins: false, sessions: false, emergency: false });
  const [sessionQuery, setSessionQuery] = useState("");
  const [sessionFilter, setSessionFilter] = useState('all');
  const [revokingSelfOthers, setRevokingSelfOthers] = useState(false);
  const [auditRefresh, setAuditRefresh] = useState(0);
  const [auditPreset, setAuditPreset] = useState(null);
  const [securityFailures, setSecurityFailures] = useState(null);
  const loadVersion = useRef(0);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [inspectingAdmin, setInspectingAdmin] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [customerLookup, setCustomerLookup] = useState('');
  const [customerResults, setCustomerResults] = useState([]);

  useEffect(() => {
    const paramSection = searchParams.get('section');
    setSection(VALID_SECTIONS.has(paramSection) ? paramSection : 'admins');
  }, [searchParams]);

  const switchSection = (next) => {
    setSection(next);
    const params = new URLSearchParams(searchParams);
    params.set('tab', 'super-admin');
    if (next !== 'audit') setAuditPreset(null);
    if (next === 'admins') params.delete('section');
    else params.set('section', next);
    setSearchParams(params, { replace: true });
  };

  // Step-Up Password confirmation state for critical Super Admin operations.
  const [stepUp, setStepUp] = useState(null); // { title, description, confirmLabel, run: async (password) => void }
  const [stepUpError, setStepUpError] = useState('');
  const [stepUpBusy, setStepUpBusy] = useState(false);

  const load = async () => {
    const version = ++loadVersion.current;
    setLoading(true);
    onLoadingChange?.(true);
    const needAdmins = !forcedSection || forcedSection === 'admins';
    const needSessions = !forcedSection || forcedSection === 'admins' || forcedSection === 'sessions';
    const needEmergency = !forcedSection || forcedSection === 'emergency';
    const needSecurity = !forcedSection;
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

    const jobs = [];
    if (needAdmins) jobs.push(['admins', 'Quản trị viên', api.get('/admin/admins', { auth: true })]);
    if (needSessions) jobs.push(['sessions', 'Phiên đăng nhập', api.get('/admin/admins/sessions', { auth: true })]);
    if (needEmergency) jobs.push(['emergency', 'Công tắc khẩn cấp', api.get('/admin/emergency', { auth: true })]);
    if (needSecurity) {
      jobs.push([
        'security',
        'Cảnh báo bảo mật',
        api.get(`/admin/audit-logs?${new URLSearchParams({ scope: 'admin', action: 'ADMIN_STEPUP_FAILED', from: today, to: today, limit: '1' })}`, { auth: true }),
      ]);
    }

    const settled = await Promise.allSettled(jobs.map(([, , promise]) => promise));
    if (version !== loadVersion.current) return;

    const failed = [];
    const nextAvailability = { ...availability };
    jobs.forEach(([key, label], index) => {
      const res = settled[index];
      if (res.status === 'fulfilled') {
        if (key === 'admins') {
          nextAvailability.admins = true;
          setRows(res.value.data || []);
          setSummary(res.value.pagination?.summary || {});
        } else if (key === 'sessions') {
          nextAvailability.sessions = true;
          setSessionRows(res.value.data || []);
          setSessionSummary(res.value.pagination?.summary || {});
        } else if (key === 'emergency') {
          nextAvailability.emergency = true;
          setEmergency(res.value.data);
          setEmergencyDraft(res.value.data);
        } else if (key === 'security') {
          setSecurityFailures(res.value.pagination?.totalItems ?? null);
        }
      } else {
        if (key !== 'security') nextAvailability[key] = false;
        else setSecurityFailures(null);
        failed.push(label);
      }
    });

    setAvailability(nextAvailability);
    setError(failed.length ? `Chưa tải được: ${failed.join(', ')}. Vui lòng làm mới.` : '');
    setAuditRefresh((n) => n + 1);
    setLoading(false);
    onLoadingChange?.(false);
  };
  useEffect(() => {
    void load();
    return () => {
      ++loadVersion.current;
      onLoadingChange?.(false);
    };
  }, [refreshSignal, forcedSection, onLoadingChange]);

  useEffect(() => {
    const boundaries = [emergencyDraft.maintenanceScheduleStart, emergencyDraft.maintenanceScheduleEnd]
      .filter(Boolean)
      .map((value) => Date.parse(`${value}:00+07:00`))
      .filter((value) => Number.isFinite(value) && value > emergencyClock)
      .sort((a, b) => a - b);
    if (!boundaries.length) return undefined;
    const timer = window.setTimeout(
      () => setEmergencyClock(Date.now()),
      Math.min(boundaries[0] - emergencyClock + 1000, 2147483000),
    );
    return () => window.clearTimeout(timer);
  }, [emergencyDraft.maintenanceScheduleStart, emergencyDraft.maintenanceScheduleEnd, emergencyClock]);

  useEffect(() => {
    if (!modalOpen || form.mode !== 'promote') return undefined;
    const term = customerLookup.trim();
    if (term.length < 2) {
      setCustomerResults([]);
      return undefined;
    }
    let active = true;
    const timer = setTimeout(() => {
      api.get(`/admin/users?${new URLSearchParams({ q: term, status: 'active', page: '1', limit: '8' })}`, { auth: true })
        .then((p) => { if (active) setCustomerResults(p.data || []); })
        .catch(() => { if (active) setCustomerResults([]); });
    }, 200);
    return () => { active = false; clearTimeout(timer); };
  }, [modalOpen, form.mode, customerLookup]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((item) => {
      if (roleFilter === 'super' && !item.isSuperAdmin) return false;
      if (roleFilter === 'sub' && item.isSuperAdmin) return false;
      if (roleFilter === 'blocked' && item.status === 'active') return false;
      if (!q) return true;
      return `${item.fullName || ''} ${item.email || ''} ${item.phone || ''}`.toLowerCase().includes(q);
    });
  }, [rows, query, roleFilter]);

  const emergencyDirty = (
    emergencyDraft.maintenanceMode !== emergency.maintenanceMode
    || emergencyDraft.registrationLocked !== emergency.registrationLocked
    || emergencyDraft.ordersEnabled !== emergency.ordersEnabled
    || (emergencyDraft.maintenanceMessage || '').trim() !== (emergency.maintenanceMessage || '').trim()
    || emergencyDraft.maintenanceScheduleStart !== emergency.maintenanceScheduleStart
    || emergencyDraft.maintenanceScheduleEnd !== emergency.maintenanceScheduleEnd
  );

  const requestStepUp = ({ title, description, confirmLabel, run }) => {
    setStepUpError('');
    setStepUpBusy(false);
    setStepUp({ title, description, confirmLabel, run });
  };

  const handleStepUpConfirm = async (superAdminPassword) => {
    if (!stepUp) return;
    setStepUpBusy(true);
    setStepUpError('');
    try {
      await stepUp.run(superAdminPassword);
      setStepUp(null);
    } catch (err) {
      const msg = extractApiError(err);
      const isStepUpField = Array.isArray(err?.errors)
        && err.errors.some((item) => item?.field === 'superAdminPassword');
      if (isStepUpField || err?.status === 401) {
        setStepUpError(msg);
      } else {
        setStepUp(null);
        notify(msg, 'error');
      }
    } finally {
      setStepUpBusy(false);
    }
  };

  const openCreate = (mode = 'create') => {
    setForm({ ...EMPTY_FORM, mode });
    setShowPassword(false);
    setCustomerLookup('');
    setCustomerResults([]);
    setModalOpen(true);
  };

  const switchAddMode = (nextMode) => {
    setForm((current) => ({
      ...EMPTY_FORM,
      mode: nextMode,
      isSuperAdmin: current.isSuperAdmin,
      adminPermissions: current.adminPermissions,
    }));
    setShowPassword(false);
    setCustomerLookup('');
    setCustomerResults([]);
  };

  const openEdit = (item) => {
    setForm({
      mode: 'edit',
      id: item.id,
      originalIsSuperAdmin: Boolean(item.isSuperAdmin),
      promoteUserId: '',
      fullName: item.fullName || '',
      email: item.email || '',
      phone: item.phone || '',
      password: '',
      status: item.status || 'active',
      isSuperAdmin: Boolean(item.isSuperAdmin),
      adminPermissions: Array.isArray(item.adminPermissions) ? [...item.adminPermissions] : [],
    });
    setShowPassword(false);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setShowPassword(false);
    setForm(EMPTY_FORM);
    setCustomerLookup('');
    setCustomerResults([]);
  };

  const applyPreset = (preset) => {
    setForm((current) => ({
      ...current,
      isSuperAdmin: preset.isSuperAdmin,
      adminPermissions: [...preset.permissions],
    }));
  };

  const togglePerm = (key) => {
    setForm((current) => {
      const next = new Set(current.adminPermissions);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return { ...current, isSuperAdmin: false, adminPermissions: [...next] };
    });
  };

  const selectCustomer = (customer) => {
    setForm((current) => ({
      ...current,
      promoteUserId: String(customer.id),
      promoteGoogleLinked: Boolean(customer.googleLinked),
      password: '',
      fullName: customer.fullName || '',
      email: customer.email || '',
    }));
    setCustomerLookup(`${customer.fullName} (#${customer.id} · ${customer.email})`);
    setCustomerResults([]);
  };

  const submit = async (event) => {
    event.preventDefault();
    const isSelf = form.mode === 'edit' && Number(form.id) === Number(currentUser?.id);

    if (!form.isSuperAdmin && form.adminPermissions.length === 0) {
      notify('Vui lòng chọn ít nhất 1 quyền quản trị hoặc bật chế độ Super Admin.', 'error');
      return;
    }

    if (form.mode === 'promote') {
      if (!form.promoteUserId) {
        notify('Vui lòng tìm và chọn tài khoản khách hàng cần nâng cấp.', 'error');
        return;
      }
      if ((form.promoteGoogleLinked || form.password) && (form.password.length < 8 || utf8ByteLength(form.password) > 72)) {
        notify('Hãy đặt mật khẩu mới từ 8 ký tự, tối đa 72 byte.', 'error');
        return;
      }
      const executePromote = async (superAdminPassword) => {
        const payload = await api.post('/admin/admins', {
          promoteUserId: Number(form.promoteUserId),
          ...(form.password ? { password: form.password } : {}),
          isSuperAdmin: form.isSuperAdmin,
          adminPermissions: form.isSuperAdmin ? undefined : form.adminPermissions,
          ...(superAdminPassword ? { superAdminPassword } : {}),
        }, { auth: true });
        notify(payload.message);
        closeModal();
        await load();
      };
      requestStepUp({
        title: 'Xác nhận cấp quyền quản trị',
        description: 'Nhập mật khẩu Super Admin của bạn để xác nhận thao tác.',
        confirmLabel: 'Xác nhận',
        run: executePromote,
      });
      return;
    }

    const fullName = String(form.fullName || '').trim();
    const email = String(form.email || '').trim().toLowerCase();
    const phone = normalizePhone(form.phone);
    if (fullName.length < 2 || fullName.length > 120) {
      notify('Họ tên phải có từ 2 đến 120 ký tự.', 'error');
      return;
    }
    if (phone && !isValidPhone(phone)) {
      notify('Số điện thoại không hợp lệ (cần 8–15 chữ số).', 'error');
      return;
    }

    const rawPassword = String(form.password || '');
    if ((form.mode === 'create' || rawPassword.length > 0) && (rawPassword.length < 8 || utf8ByteLength(rawPassword) > 72)) {
      notify('Mật khẩu phải từ 8 ký tự và tối đa 72 byte.', 'error');
      return;
    }

    if (form.mode === 'create') {
      if (!isValidEmail(email)) {
        notify('Email không hợp lệ.', 'error');
        return;
      }
      const executeCreate = async (superAdminPassword) => {
        const payload = await api.post('/admin/admins', {
          fullName,
          email,
          phone,
          password: rawPassword,
          status: form.status,
          isSuperAdmin: form.isSuperAdmin,
          adminPermissions: form.isSuperAdmin ? undefined : form.adminPermissions,
          ...(superAdminPassword ? { superAdminPassword } : {}),
        }, { auth: true });
        notify(payload.message);
        closeModal();
        await load();
      };
      requestStepUp({
        title: 'Xác nhận cấp quyền quản trị',
        description: 'Nhập mật khẩu Super Admin của bạn để xác nhận thao tác.',
        confirmLabel: 'Xác nhận',
        run: executeCreate,
      });
      return;
    }

    // Edit existing admin
    const needsStepUp = !isSelf || Boolean(rawPassword);
    const executeEdit = async (superAdminPassword) => {
      const body = { fullName, phone };
      if (rawPassword) body.password = rawPassword;
      if (!isSelf) {
        body.status = form.status;
        body.isSuperAdmin = form.isSuperAdmin;
        body.adminPermissions = form.isSuperAdmin ? undefined : form.adminPermissions;
      }
      if (superAdminPassword) body.superAdminPassword = superAdminPassword;

      const payload = await api.put(`/admin/admins/${form.id}`, body, { auth: true });
      notify(payload.message);
      if (payload.data?.reloginRequired) {
        closeModal();
        navigate('/', { replace: true });
        await logout({ remote: false });
        openAuthModal({ tab: 'login', redirectAdminToDashboard: true });
        return;
      }
      if (isSelf && payload.data) {
        updateSessionUser({ ...currentUser, ...payload.data });
      }
      closeModal();
      await load();
    };

    if (needsStepUp) {
      requestStepUp({
        title: 'Xác nhận cập nhật quyền quản trị',
        description: 'Nhập mật khẩu Super Admin để xác nhận thay đổi bảo mật.',
        confirmLabel: 'Xác nhận thay đổi',
        run: executeEdit,
      });
      return;
    }

    try {
      await executeEdit();
    } catch (err) {
      notify(extractApiError(err), 'error');
    }
  };

  const toggleStatus = (item) => {
    const nextStatus = item.status === 'active' ? 'blocked' : 'active';
    requestStepUp({
      title: 'Xác nhận đổi trạng thái quản trị viên',
      description: `Xác nhận ${nextStatus === 'blocked' ? 'khóa' : 'mở khóa'} tài khoản ${item.email}.`,
      confirmLabel: 'Xác nhận',
      run: async (superAdminPassword) => {
        setBusyId(item.id);
        try {
          const payload = await api.put(`/admin/admins/${item.id}`, { status: nextStatus, superAdminPassword }, { auth: true });
          notify(payload.message);
          await load();
        } finally { setBusyId(null); }
      },
    });
  };
  const revokeAdmin = (item) => {
    requestStepUp({
      title: 'Xác nhận thu hồi quyền quản trị',
      description: `Thu hồi toàn bộ quyền Admin của ${item.fullName} (${item.email})? Tài khoản sẽ trở thành khách hàng thường và bị đăng xuất ngay lập tức.`,
      confirmLabel: 'Thu hồi quyền Admin',
      run: async (superAdminPassword) => {
        setBusyId(item.id);
        try {
          const payload = await api.delete(`/admin/admins/${item.id}`, {
            auth: true,
            body: { superAdminPassword },
          });
          notify(payload.message);
          await load();
        } finally {
          setBusyId(null);
        }
      },
    });
  };

  const kickSingleAdmin = (item) => {
    requestStepUp({
      title: 'Xác nhận thu hồi phiên đăng nhập',
      description: `Đăng xuất toàn bộ phiên của ${item.email}?`,
      confirmLabel: 'Đăng xuất ngay',
      run: async (superAdminPassword) => {
        setBusyId(`kick-${item.userId}`);
        try {
          const payload = await api.post(`/admin/admins/${item.userId}/revoke-sessions`, { superAdminPassword }, { auth: true });
          notify(payload.message);
          await load();
        } finally { setBusyId(null); }
      },
    });
  };
  const kickAllSubAdmins = () => {
    requestStepUp({
      title: 'Đăng xuất khẩn cấp toàn bộ Admin phụ',
      description: `Tất cả ${sessionSummary.subAdminSessions} phiên đăng nhập của Admin phụ sẽ bị thu hồi ngay lập tức. Nhập mật khẩu Super Admin để xác nhận.`,
      confirmLabel: 'Đá toàn bộ Admin phụ',
      run: async (superAdminPassword) => {
        const payload = await api.post('/admin/admins/sessions/revoke-all', { superAdminPassword }, { auth: true });
        notify(payload.message);
        await load();
      },
    });
  };

  const saveEmergency = (event) => {
    event.preventDefault();
    const turningOnMaint = emergencyDraft.maintenanceMode && !emergency.maintenanceMode;
    const turningOnLock = emergencyDraft.registrationLocked && !emergency.registrationLocked;
    const pausingOrders = !emergencyDraft.ordersEnabled && emergency.ordersEnabled;
    const changingSchedule = emergencyDraft.maintenanceScheduleStart !== emergency.maintenanceScheduleStart
      || emergencyDraft.maintenanceScheduleEnd !== emergency.maintenanceScheduleEnd;
    const warningNote = turningOnMaint
      ? 'Bật chế độ bảo trì sẽ chặn khách hàng truy cập & đặt hàng trên cửa hàng (Admin vẫn hoạt động bình thường).'
      : turningOnLock
        ? 'Bật khóa đăng ký sẽ tạm ngưng toàn bộ đăng ký mới (email & Google).'
        : pausingOrders
          ? 'Tạm dừng nhận đơn sẽ giữ cửa hàng cho khách xem nhưng chặn tạo đơn mới, kể cả khi gọi API trực tiếp.'
          : changingSchedule
            ? 'Lịch sẽ tự bật bảo trì vào thời điểm bắt đầu và tự kết thúc vào thời điểm kết thúc theo giờ Việt Nam.'
            : 'Nhập mật khẩu Super Admin để lưu thay đổi công tắc khẩn cấp.';

    requestStepUp({
      title: 'Xác nhận cập nhật công tắc khẩn cấp',
      description: warningNote,
      confirmLabel: 'Lưu công tắc khẩn cấp',
      run: async (superAdminPassword) => {
        const payload = await api.put('/admin/emergency', {
          maintenanceMode: Boolean(emergencyDraft.maintenanceMode),
          maintenanceMessage: emergencyDraft.maintenanceMessage,
          registrationLocked: Boolean(emergencyDraft.registrationLocked),
          ordersEnabled: Boolean(emergencyDraft.ordersEnabled),
          maintenanceScheduleStart: emergencyDraft.maintenanceScheduleStart || '',
          maintenanceScheduleEnd: emergencyDraft.maintenanceScheduleEnd || '',
          superAdminPassword,
        }, { auth: true });
        notify(payload.message);
        if (payload.data) {
          setEmergency(payload.data);
          setEmergencyDraft(payload.data);
        }
        await reloadContent?.();
      },
    });
  };

  const revokeOwnOtherSessions = async () => {
    setRevokingSelfOthers(true);
    try {
      await api.post('/admin/sessions/revoke-others', {}, { auth: true });
      notify('Đã thu hồi các phiên đăng nhập khác của bạn.');
      await load();
    } catch (err) {
      notify(extractApiError(err), 'error');
    } finally {
      setRevokingSelfOthers(false);
    }
  };

  const restoreNormalOperation = () => {
    requestStepUp({
      title: 'Khôi phục hoạt động bình thường',
      description: 'Tắt bảo trì, xóa lịch bảo trì, mở lại đăng ký và tiếp tục nhận đơn ngay lập tức. Nhập mật khẩu Super Admin để xác nhận.',
      confirmLabel: 'Khôi phục ngay',
      run: async (superAdminPassword) => {
        const payload = await api.put('/admin/emergency', {
          maintenanceMode: false,
          maintenanceMessage: emergencyDraft.maintenanceMessage,
          registrationLocked: false,
          ordersEnabled: true,
          maintenanceScheduleStart: '',
          maintenanceScheduleEnd: '',
          superAdminPassword,
        }, { auth: true });
        notify('Đã tắt toàn bộ chế độ khẩn cấp. Cửa hàng hoạt động bình thường.');
        if (payload.data) {
          setEmergency(payload.data);
          setEmergencyDraft(payload.data);
        }
        await reloadContent?.();
      },
    });
  };

  const isEditingSelf = form.mode === 'edit' && Number(form.id) === Number(currentUser?.id);
  const savedStartMs = emergency.maintenanceScheduleStart ? Date.parse(`${emergency.maintenanceScheduleStart}:00+07:00`) : NaN;
  const savedEndMs = emergency.maintenanceScheduleEnd ? Date.parse(`${emergency.maintenanceScheduleEnd}:00+07:00`) : NaN;
  const savedScheduleActive = Number.isFinite(savedStartMs) && Number.isFinite(savedEndMs) && emergencyClock >= savedStartMs && emergencyClock < savedEndMs && savedStartMs < savedEndMs;
  const savedSchedulePending = Number.isFinite(savedStartMs) && Number.isFinite(savedEndMs) && emergencyClock < savedStartMs && savedStartMs < savedEndMs;
  const emergencyActive = availability.emergency && (emergency.maintenanceMode || savedScheduleActive || emergency.registrationLocked || emergency.ordersEnabled === false || savedSchedulePending);
  const draftStartMs = emergencyDraft.maintenanceScheduleStart ? Date.parse(`${emergencyDraft.maintenanceScheduleStart}:00+07:00`) : NaN;
  const draftEndMs = emergencyDraft.maintenanceScheduleEnd ? Date.parse(`${emergencyDraft.maintenanceScheduleEnd}:00+07:00`) : NaN;
  const draftSchedulePending = Number.isFinite(draftStartMs) && Number.isFinite(draftEndMs) && emergencyClock < draftStartMs && draftStartMs < draftEndMs;
  const draftScheduleActive = Number.isFinite(draftStartMs) && Number.isFinite(draftEndMs) && emergencyClock >= draftStartMs && emergencyClock < draftEndMs && draftStartMs < draftEndMs;
  const draftMaintenanceActive = emergencyDraft.maintenanceMode || draftScheduleActive;
  const stat = (available, value) => available && value != null ? value : "—";
  const sessionByUserId = useMemo(
    () => new Map(sessionRows.map((s) => [Number(s.userId), s])),
    [sessionRows],
  );
  const onlineAdminCount = sessionRows.filter((item) => Number(item.activeSessionCount || 0) > 0).length;
  const offlineAdminCount = Math.max(0, sessionRows.length - onlineAdminCount);
  const filteredSessions = sessionRows.filter((item) => {
    const isOnline = Number(item.activeSessionCount || 0) > 0;
    if (sessionFilter === 'online' && !isOnline) return false;
    if (sessionFilter === 'offline' && isOnline) return false;
    const q = sessionQuery.trim().toLowerCase();
    if (!q) return true;
    return [item.fullName, item.email].some((value) => String(value || '').toLowerCase().includes(q));
  });
  const previewMessage = (emergencyDraft.maintenanceMessage || '').trim()
    || 'Hệ thống đang bảo trì nâng cấp dịch vụ. Vui lòng quay lại sau ít phút hoặc liên hệ Zalo hỗ trợ.';

  return (
    <div className="hp-admin-extension hp-sa-workspace">
      {!forcedSection && (
        <>
          <div className="hp-sa-overview">
            <div className="hp-sa-overview__heading">

              <div><h2>Trung tâm quản trị</h2><p>Nhân sự, phân quyền, bảo mật và vận hành hệ thống.</p></div>
              <span className="hp-role-badge hp-role-badge--super"> Super Admin</span>
            </div>
            <div className="hp-sa-kpis">
              {[
                { label: "Quản trị viên", value: stat(availability.admins, summary.total), detail: availability.admins && summary.blocked != null ? summary.blocked + " tài khoản bị khóa" : "Chưa tải được", tab: "admins", filter: "all" },
                { label: "Super Admin", value: stat(availability.admins, summary.superAdmins), detail: "Toàn quyền hệ thống", tab: "admins", filter: "super" },
                { label: "Phiên đăng nhập", value: stat(availability.sessions, sessionSummary.totalActiveSessions), detail: availability.sessions && sessionSummary.subAdminSessions != null ? sessionSummary.subAdminSessions + " phiên Admin phụ" : "Chưa tải được", tab: "sessions" },
                { label: "Cảnh báo bảo mật", value: securityFailures ?? "—", detail: "Xác nhận mật khẩu sai hôm nay", tab: "audit", warning: securityFailures > 0, security: true },
              ].map(({ label, value, detail, tab, filter, warning, security }) => (
                <button key={label} type="button" className={"hp-sa-kpi " + (warning ? "is-warn" : "")} onClick={() => { if (filter) setRoleFilter(filter); if (security) setAuditPreset({ day: new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()), key: Date.now() }); switchSection(tab); }}>

                  <span className="hp-sa-kpi__body"><span>{label}</span><strong>{value}</strong><small>{detail}</small></span>
                </button>
              ))}
            </div>
          </div>
          <div className="hp-sa-subnav">
            <div className="hp-admin-filters hp-admin-filters--tabs hp-sa-tabs" role="tablist" aria-label="Phân mục Super Admin">
              {[["admins", "Quản trị viên"], ["sessions", "Bảo mật"], ["audit", "Nhật ký"], ["emergency", "Hệ thống"]].map(([key, label]) => (
                <button key={key} id={"hp-sa-tab-" + key} type="button" role="tab" aria-controls={"hp-sa-panel-" + key} aria-selected={section === key} className={section === key ? "selected" : ""} onClick={() => { if (key === "audit") setAuditPreset(null); switchSection(key); }}>
                  <span>{label}</span>{key === "emergency" && emergencyActive && <i className="hp-sa-tab-dot" aria-label="Đang bật công tắc" />}
                </button>
              ))}
            </div>
            <button type="button" className="ao-foot-btn hp-sa-refresh" disabled={loading} onClick={load}> {loading ? "Đang tải…" : "Làm mới"}</button>
          </div>
        </>
      )}
      {error && <AdminStateBox variant="error" message={error} actionLabel="Thử lại" onAction={load} />}
      <div id={`hp-sa-panel-${section}`} role="tabpanel" aria-labelledby={`hp-sa-tab-${section}`} className="hp-sa-tab-content">
      {/* SUB-TAB 1: Admin Accounts & Granular Permissions */}
      {section === 'admins' && (
        <section className="admin-panel hp-admin-panel">
          <div className="admin-panel__head hp-sa-card-head">
            <h2>Danh sách quản trị viên</h2>
            <button type="button" className="button button--primary pressable" onClick={() => openCreate('create')} disabled={!availability.admins || loading}>
              Thêm quản trị viên
            </button>
          </div>

          <div className="hp-admin-toolbar">
            <div className="hp-admin-filters" role="group" aria-label="Lọc vai trò">
              {[
                ['all', `Tất cả (${stat(availability.admins, summary.total)})`],
                ['super', `Super Admin (${stat(availability.admins, summary.superAdmins)})`],
                ['sub', `Admin phụ (${stat(availability.admins, summary.subAdmins)})`],
                ['blocked', `Đã khóa (${stat(availability.admins, summary.blocked)})`],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={roleFilter === key ? 'selected' : ''}
                  onClick={() => setRoleFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <AdminSearchInput
              value={query}
              onChange={setQuery}
              placeholder="Tìm tên, email, SĐT..."
              ariaLabel="Tìm quản trị viên"
            />
          </div>

          {!availability.admins ? (
            loading
              ? <AdminStateBox variant="loading" message="Đang tải danh sách quản trị viên..." />
              : <AdminStateBox variant="empty" title="Không thể tải danh sách quản trị viên" message="Vui lòng thử làm mới lại trang." />
          ) : filteredRows.length === 0 ? (
            <AdminStateBox variant="empty" title="Không tìm thấy quản trị viên phù hợp" message="Thử đổi bộ lọc vai trò hoặc từ khóa tìm kiếm." />
          ) : (
            <div className="hp-admin-table-scroll">
              <table className="hp-admin-table hp-admin-table--responsive hp-sa-table hp-sa-table--admins">
                <thead>
                  <tr>
                    <th>Quản trị viên</th>
                    <th>Vai trò</th>
                    <th>Phạm vi quyền</th>
                    <th>Trạng thái</th>
                    <th className="is-action-head">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((item) => {
                    const isSelf = Number(item.id) === Number(currentUser?.id);
                    const isActive = item.status === 'active';
                    const isBusy = busyId === item.id || loading;
                    const perms = item.adminPermissions || [];
                    const visiblePerms = perms.slice(0, 3);
                    const hiddenCount = Math.max(0, perms.length - visiblePerms.length);
                    const allPermLabels = perms.map((k) => ADMIN_PERMISSION_MAP[k]?.label || k).join(', ');
                    const sessionInfo = sessionByUserId.get(Number(item.id));
                    const activeSessions = Number(sessionInfo?.activeSessionCount || 0);
                    return (
                      <tr key={item.id}>
                        <td data-label="Quản trị viên">
                          <div className="hp-sa-person">
                            <div className="hp-sa-person__info">
                              <strong>
                                {item.fullName}
                                {isSelf && <span className="ap-badge-pill hp-admin-badge-gap">Bạn</span>}
                              </strong>
                              <small>{item.email}</small>
                              {item.phone && <small>{item.phone}</small>}
                            </div>
                          </div>
                        </td>
                        <td data-label="Vai trò">
                          <span className={`hp-role-badge ${item.isSuperAdmin ? 'hp-role-badge--super' : 'hp-role-badge--sub'}`}>

                            {item.isSuperAdmin ? 'Super Admin' : 'Admin phụ'}
                          </span>
                        </td>
                        <td data-label="Phạm vi quyền">
                          {item.isSuperAdmin ? (
                            <span className="hp-sa-full-access">Toàn quyền hệ thống</span>
                          ) : (
                            <div className="hp-perm-badges" title={allPermLabels}>
                              {visiblePerms.map((key) => (
                                <span key={key} className="hp-perm-chip">
                                  {ADMIN_PERMISSION_MAP[key]?.label || key}
                                </span>
                              ))}
                              {hiddenCount > 0 && (
                                <button
                                  type="button"
                                  className="hp-perm-chip hp-perm-chip--more hp-perm-chip--btn"
                                  onClick={() => setInspectingAdmin(item)}
                                >
                                  +{hiddenCount} quyền
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                        <td data-label="Trạng thái">
                          <div className="hp-sa-status-cell">
                            <span className={`status-badge ${isActive ? 'status-badge--completed' : 'status-badge--cancelled'}`}>
                              {isActive ? 'Hoạt động' : 'Đã khóa'}
                            </span>
                            {availability.sessions && (
                              <span className={`hp-sa-online-pill ${activeSessions > 0 ? 'is-online' : ''}`}>
                                {activeSessions > 0
                                  ? `Online · ${activeSessions} phiên`
                                  : sessionInfo?.lastActiveAt
                                    ? `Lần cuối: ${formatServiceDate(sessionInfo.lastActiveAt)}`
                                    : 'Ngoại tuyến'}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="is-action">
                          <AdminActionMenu triggerIcon={MoreHorizontal} items={[
                            { label: isSelf ? "Sửa hồ sơ" : "Chỉnh sửa & phân quyền",  onClick: () => openEdit(item) },
                            {
                              label: "Xem nhật ký người này",

                              onClick: () => navigate(`/admin?tab=super-audit&actorId=${item.id}`),
                            },
                            !isSelf && !isBusy && activeSessions > 0 && sessionInfo && {
                              label: `Đăng xuất ngay (${activeSessions} phiên)`,

                              onClick: () => kickSingleAdmin(sessionInfo),
                            },
                            !isSelf && !isBusy && { label: isActive ? "Khóa tài khoản" : "Mở khóa", onClick: () => toggleStatus(item) },
                            !isSelf && !isBusy && { label: "Thu hồi quyền Admin",  danger: true, onClick: () => revokeAdmin(item) },
                          ]} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* SUB-TAB 2: Global Admin Sessions & Emergency Kick */}
      {section === 'sessions' && (
        <div className="hp-sa-stack">
          <div className={`hp-sa-kick-bar ${sessionSummary.subAdminSessions > 0 ? 'has-sessions' : ''}`}>
            <div className="hp-sa-kick-bar__copy">
              <div>
                <strong>Thu hồi khẩn cấp toàn bộ phiên Admin phụ</strong>
                <p>
                  {!availability.sessions
                    ? 'Chưa tải được trạng thái phiên đăng nhập.'
                    : sessionSummary.subAdminSessions > 0
                      ? `Hiện có ${sessionSummary.subAdminSessions} phiên từ ${sessionSummary.activeSubAdmins} Admin phụ đang hoạt động. Bấm để đăng xuất toàn bộ ngay lập tức (giữ nguyên phiên Super Admin của bạn).`
                      : 'Hiện không có phiên đăng nhập nào từ Admin phụ đang mở.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              className="hp-sa-panic-btn pressable"
              disabled={loading || !availability.sessions || !sessionSummary.subAdminSessions}
              onClick={kickAllSubAdmins}
            >

              <span>Đá toàn bộ Admin phụ ({stat(availability.sessions, sessionSummary.subAdminSessions)})</span>
            </button>
          </div>

          <section className="admin-panel hp-admin-panel">
            <div className="admin-panel__head hp-sa-card-head">
              <h2>Phiên theo tài khoản</h2>
              <span className="admin-count-badge">{stat(availability.sessions, sessionSummary.totalActiveSessions)} phiên đang mở</span>
            </div>

            <div className="hp-admin-toolbar">
              <div className="hp-admin-filters" role="group" aria-label="Lọc trạng thái trực tuyến">
                {[
                  ['all', `Tất cả (${sessionRows.length})`],
                  ['online', `Đang online (${onlineAdminCount})`],
                  ['offline', `Ngoại tuyến (${offlineAdminCount})`],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={sessionFilter === key ? 'selected' : ''}
                    onClick={() => setSessionFilter(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <AdminSearchInput
                value={sessionQuery}
                onChange={setSessionQuery}
                placeholder="Tìm tên, email..."
                ariaLabel="Tìm phiên đăng nhập"
              />
            </div>

            {!availability.sessions ? (
              loading
                ? <AdminStateBox variant="loading" message="Đang tải danh sách phiên đăng nhập..." />
                : <AdminStateBox variant="empty" title="Không thể tải phiên đăng nhập" message="Vui lòng bấm Làm mới để thử lại." />
            ) : filteredSessions.length === 0 ? (
              <AdminStateBox variant="empty" title="Không có quản trị viên phù hợp" message="Thử chọn bộ lọc trạng thái khác." />
            ) : (
              <div className="hp-admin-table-scroll">
                <table className="hp-admin-table hp-admin-table--responsive hp-sa-table hp-sa-table--sessions">
                  <thead>
                    <tr>
                      <th>Quản trị viên</th>
                      <th>Vai trò</th>
                      <th>Trạng thái phiên</th>
                      <th>Hoạt động gần nhất</th>
                      <th>Hạn phiên muộn nhất</th>
                      <th className="is-action-head">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSessions.map((item) => {
                      const kicking = busyId === `kick-${item.userId}`;
                      const count = Number(item.activeSessionCount || 0);
                      return (
                        <tr key={item.userId}>
                          <td data-label="Quản trị viên">
                            <div className="hp-sa-person">
                              <div className="hp-sa-person__info">
                                <strong>
                                  {item.fullName}
                                  {item.isSelf && <span className="ap-badge-pill hp-admin-badge-gap">Bạn</span>}
                                </strong>
                                <small>{item.email}</small>
                              </div>
                            </div>
                          </td>
                          <td data-label="Vai trò">
                            <span className={`hp-role-badge ${item.isSuperAdmin ? 'hp-role-badge--super' : 'hp-role-badge--sub'}`}>
                              {item.isSuperAdmin ? 'Super Admin' : 'Admin phụ'}
                            </span>
                          </td>
                          <td data-label="Trạng thái phiên">
                            <span className={`hp-sa-online-pill ${count > 0 ? 'is-online' : ''}`}>
                              {count > 0 ? `Online · ${count} phiên` : 'Ngoại tuyến'}
                            </span>
                          </td>
                          <td data-label="Hoạt động gần nhất">
                            <span>{item.lastActiveAt ? formatServiceDate(item.lastActiveAt) : 'Chưa trực tuyến'}</span>
                          </td>
                          <td data-label="Hạn phiên muộn nhất">
                            <span>{item.latestExpiryAt ? formatServiceDate(item.latestExpiryAt) : '—'}</span>
                          </td>
                          <td className="is-action">
                            <AdminActionMenu
                              triggerIcon={MoreHorizontal}
                              items={[
                                item.isSelf && count > 1 && !revokingSelfOthers && {
                                  label: `Thu hồi ${count - 1} phiên khác của tôi`,
                                  onClick: revokeOwnOtherSessions,
                                },
                                !item.isSelf && count > 0 && !kicking && {
                                  label: `Đăng xuất ngay (${count} phiên)`,
                                  danger: true,
                                  onClick: () => kickSingleAdmin(item),
                                },
                                {
                                  label: 'Xem nhật ký người này',
                                  onClick: () => navigate(`/admin?tab=super-audit&actorId=${item.userId}`),
                                },
                              ]}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB 3: Emergency Switches (2-column split matching Cài đặt website) */}
      {section === 'emergency' && (
        <div className="hp-sa-stack">
          {!availability.emergency ? (
            <section className="admin-panel hp-admin-panel">
              {loading
                ? <AdminStateBox variant="loading" message="Đang tải trạng thái hệ thống..." />
                : <AdminStateBox variant="empty" title="Không thể đọc trạng thái hệ thống" message="Các công tắc đã được vô hiệu hóa để đảm bảo an toàn." />}
            </section>
          ) : (
            <form className="hp-sa-emergency-layout" onSubmit={saveEmergency}>
              <div className="hp-sa-emergency-main">
                {/* Switch Card 1: Maintenance Mode */}
                <section className={`admin-panel hp-admin-panel hp-sa-switch-panel ${draftMaintenanceActive ? 'is-danger' : ''}`}>
                  <div className="hp-sa-switch-row">
                    <div className="hp-sa-switch-copy">
                      <div>
                        <div className="hp-sa-switch-title">
                          <h3>Chế độ bảo trì cửa hàng</h3>
                          <span className={`status-badge ${draftMaintenanceActive ? 'status-badge--danger' : draftSchedulePending ? 'status-badge--pending' : 'status-badge--completed'}`}>
                            {draftMaintenanceActive ? 'Đang bảo trì' : draftSchedulePending ? 'Đã hẹn lịch' : 'Đang hoạt động'}
                          </span>
                        </div>
                        <p>Khách hàng truy cập cửa hàng sẽ thấy màn hình bảo trì và bị chặn đặt đơn mới. Riêng tài khoản Admin vẫn truy cập bình thường.</p>
                      </div>
                    </div>
                    <label className="hp-toggle" aria-label="Bật hoặc tắt bảo trì ngay">
                      <input
                        type="checkbox"
                        checked={Boolean(emergencyDraft.maintenanceMode)}
                        onChange={(e) => setEmergencyDraft((c) => ({ ...c, maintenanceMode: e.target.checked }))}
                      />
                      <span className="hp-toggle__track" aria-hidden="true" />
                    </label>
                  </div>

                  <div className="hp-sa-maint-msg">
                    <div className="hp-sa-maint-msg__head">
                      <label htmlFor="hp-maint-message-input">Thông báo hiển thị trên màn hình bảo trì</label>
                      <span>{(emergencyDraft.maintenanceMessage || '').length}/600</span>
                    </div>
                    <textarea
                      id="hp-maint-message-input"
                      rows={3}
                      maxLength={600}
                      value={emergencyDraft.maintenanceMessage}
                      placeholder="Hệ thống đang bảo trì nâng cấp dịch vụ. Vui lòng quay lại sau ít phút hoặc liên hệ Zalo hỗ trợ."
                      onChange={(e) => setEmergencyDraft((c) => ({ ...c, maintenanceMessage: e.target.value }))}
                    />
                    <div className="hp-sa-presets">
                      <span>Mẫu nhanh:</span>
                      {MAINTENANCE_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setEmergencyDraft((c) => ({ ...c, maintenanceMessage: preset.text }))}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    <div className="hp-sa-maint-schedule">
                      <div className="hp-sa-maint-schedule__head">
                        <strong>Hẹn lịch tự bật / tắt</strong>
                        <span>Giờ Việt Nam (UTC+7)</span>
                      </div>
                      <div className="hp-sa-maint-schedule__fields">
                        <label>Bắt đầu<input type="datetime-local" value={emergencyDraft.maintenanceScheduleStart || ''} onChange={(e) => setEmergencyDraft((c) => ({ ...c, maintenanceScheduleStart: e.target.value }))} /></label>
                        <label>Kết thúc<input type="datetime-local" value={emergencyDraft.maintenanceScheduleEnd || ''} onChange={(e) => setEmergencyDraft((c) => ({ ...c, maintenanceScheduleEnd: e.target.value }))} /></label>
                      </div>
                      <small>Lịch chạy độc lập với công tắc bảo trì ngay. Để trống cả hai ô để hủy lịch; lịch vẫn chạy sau khi VPS khởi động lại.</small>
                    </div>
                  </div>
                </section>

                {/* Switch Card 2: Lock New Registrations */}
                <section className={`admin-panel hp-admin-panel hp-sa-switch-panel ${emergencyDraft.registrationLocked ? 'is-danger' : ''}`}>
                  <div className="hp-sa-switch-row">
                    <div className="hp-sa-switch-copy">
                      <div>
                        <div className="hp-sa-switch-title">
                          <h3>Tạm khóa đăng ký tài khoản mới</h3>
                          <span className={`status-badge ${emergencyDraft.registrationLocked ? 'status-badge--danger' : 'status-badge--completed'}`}>
                            {emergencyDraft.registrationLocked ? 'Đang khóa đăng ký' : 'Cho phép đăng ký'}
                          </span>
                        </div>
                        <p>Chặn tạo tài khoản mới qua cả Email lẫn Google khi phát hiện spam hoặc tấn công bot. Khách đã có tài khoản vẫn đăng nhập bình thường.</p>
                      </div>
                    </div>
                    <label className="hp-toggle" aria-label="Bật hoặc tắt khóa đăng ký tài khoản mới">
                      <input
                        type="checkbox"
                        checked={Boolean(emergencyDraft.registrationLocked)}
                        onChange={(e) => setEmergencyDraft((c) => ({ ...c, registrationLocked: e.target.checked }))}
                      />
                      <span className="hp-toggle__track" aria-hidden="true" />
                    </label>
                  </div>
                </section>

                {/* Switch Card 3: Pause orders without hiding the storefront */}
                <section className={`admin-panel hp-admin-panel hp-sa-switch-panel ${!emergencyDraft.ordersEnabled ? 'is-danger' : ''}`}>
                  <div className="hp-sa-switch-row">
                    <div className="hp-sa-switch-copy">
                      <div>
                        <div className="hp-sa-switch-title">
                          <h3>Tạm dừng nhận đơn mới</h3>
                          <span className={`status-badge ${!emergencyDraft.ordersEnabled ? 'status-badge--danger' : 'status-badge--completed'}`}>
                            {!emergencyDraft.ordersEnabled ? 'Đang tạm dừng' : 'Đang nhận đơn'}
                          </span>
                        </div>
                        <p>Khách vẫn xem sản phẩm và thông tin cửa hàng, nhưng không thể gửi đơn mới. API cũng từ chối tạo đơn.</p>
                      </div>
                    </div>
                    <label className="hp-toggle" aria-label="Tạm dừng hoặc tiếp tục nhận đơn mới">
                      <input
                        type="checkbox"
                        checked={!emergencyDraft.ordersEnabled}
                        onChange={(e) => setEmergencyDraft((c) => ({ ...c, ordersEnabled: !e.target.checked }))}
                      />
                      <span className="hp-toggle__track" aria-hidden="true" />
                    </label>
                  </div>
                </section>
              </div>

              {/* Right Sticky Summary & Save Rail */}
              <aside className="admin-panel hp-admin-panel hp-sa-emergency-aside">
                <div className="hp-sa-aside-head">
                  <strong>Tóm tắt áp dụng</strong>
                  <span className={`status-badge ${emergencyDirty ? 'status-badge--pending' : 'status-badge--completed'}`}>
                    {emergencyDirty ? 'Chưa lưu' : 'Đã đồng bộ'}
                  </span>
                </div>

                <div className="hp-sa-summary-list">
                  <div className="hp-sa-summary-row">
                    <span>Cửa hàng</span>
                    <strong className={draftMaintenanceActive ? 'is-danger' : draftSchedulePending ? 'is-warn' : 'is-ok'}>
                      {draftMaintenanceActive ? 'Đang bảo trì' : draftSchedulePending ? 'Đã hẹn lịch' : 'Hoạt động'}
                    </strong>
                  </div>
                  <div className="hp-sa-summary-row">
                    <span>Đăng ký mới</span>
                    <strong className={emergencyDraft.registrationLocked ? 'is-danger' : 'is-ok'}>
                      {emergencyDraft.registrationLocked ? 'Tạm khóa' : 'Đang mở'}
                    </strong>
                  </div>
                  <div className="hp-sa-summary-row">
                    <span>Nhận đơn mới</span>
                    <strong className={emergencyDraft.ordersEnabled ? 'is-ok' : 'is-danger'}>
                      {emergencyDraft.ordersEnabled ? 'Đang mở' : 'Tạm dừng'}
                    </strong>
                  </div>
                </div>

                <div className="hp-sa-preview-card">
                  <small>XEM TRƯỚC MÀN HÌNH BẢO TRÌ</small>
                  <div className="hp-sa-preview-mini">

                    <strong>Hệ thống đang bảo trì</strong>
                    <p>{previewMessage}</p>
                  </div>
                </div>

                <div className="hp-sa-aside-note">
                  <AlertTriangle size={14} />
                  <span>Mọi thay đổi yêu cầu xác nhận mật khẩu Super Admin và ghi vào Nhật ký hoạt động.</span>
                </div>

                <div className="hp-sa-aside-actions">
                  <button
                    type="submit"
                    className="button button--primary pressable"
                    disabled={!emergencyDirty || loading || !availability.emergency}
                  >
                    {emergencyDirty ? 'Lưu công tắc khẩn cấp' : 'Chưa có thay đổi mới'}
                  </button>
                  {emergencyDirty && (
                    <button
                      type="button"
                      className="ao-foot-btn hp-sa-outline-btn pressable"
                      onClick={() => setEmergencyDraft(emergency)}
                    >
                      Hoàn tác
                    </button>
                  )}
                  {emergencyActive && !emergencyDirty && (
                    <button
                      type="button"
                      className="ao-foot-btn hp-sa-restore-btn pressable"
                      disabled={loading}
                      onClick={restoreNormalOperation}
                    >
                      Tắt toàn bộ chế độ khẩn cấp
                    </button>
                  )}
                </div>
              </aside>
            </form>
          )}
        </div>
      )}

      {/* SUB-TAB 4: Detailed Admin Activity Audit Log */}
      {section === 'audit' && (
        <AuditLogPanel
          key={auditPreset?.key || "all"}
          refreshSignal={refreshSignal + auditRefresh}
          defaultQuery={auditPreset ? "ADMIN_STEPUP_FAILED" : ""}
          defaultFrom={auditPreset?.day || ""}
          defaultTo={auditPreset?.day || ""}
          defaultScope="admin"
          heading="Nhật ký hoạt động quản trị"
          description="Kiểm soát chi tiết Admin nào đã thực hiện thao tác gì, vào lúc nào và giá trị trước/sau của dữ liệu đã thay đổi."
        />
      )}

      </div>

      {modalOpen && (
        <AdminCrudModal
          title={
            form.mode === 'create'
              ? 'Tạo tài khoản quản trị viên'
              : form.mode === 'promote'
                ? 'Nâng cấp khách hàng thành quản trị viên'
                : `Cập nhật quản trị viên · ${form.fullName}`
          }
          description={
            form.mode === 'promote'
              ? 'Tài khoản khách sẽ được cấp quyền Admin, tự động gỡ liên kết Google và đăng xuất để đăng nhập lại bằng mật khẩu.'
              : 'Chọn vai trò Super Admin hoặc tích chọn các quyền cụ thể cho quản trị viên.'
          }
          submitLabel={
            form.mode === 'create'
              ? 'Tạo quản trị viên'
              : form.mode === 'promote'
                ? 'Cấp quyền Admin'
                : 'Lưu thay đổi'
          }
          className={`ao-order-crud-modal ap-crud-modal hp-sa-admin-modal ${isEditingSelf ? 'hp-sa-admin-modal--compact' : ''}`}
          placement="center"
          onClose={closeModal}
          onSubmit={submit}
        >
          <div className="hp-sa-modal-scroll">
            <div className={`hp-sa-modal-grid ${isEditingSelf ? 'is-single' : ''}`}>
              {/* Left Column: Account Details & Role */}
              <div className="hp-sa-modal-col hp-sa-modal-col--left">
                {form.mode !== 'edit' && (
                  <div className="hp-sa-modal-tabs" role="tablist" aria-label="Cách thêm quản trị viên">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={form.mode === 'create'}
                      className={form.mode === 'create' ? 'is-active' : ''}
                      onClick={() => switchAddMode('create')}
                    >
                      Tạo mới
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={form.mode === 'promote'}
                      className={form.mode === 'promote' ? 'is-active' : ''}
                      onClick={() => switchAddMode('promote')}
                    >
                      Nâng cấp khách
                    </button>
                  </div>
                )}

                {form.mode === 'promote' ? (
                  <>
                    <Field label="Tìm khách hàng đang hoạt động">
                      <input
                        type="search"
                        autoComplete="off"
                        value={customerLookup}
                        onChange={(e) => {
                          setCustomerLookup(e.target.value);
                          if (form.promoteUserId) setForm((c) => ({ ...c, promoteUserId: '', promoteGoogleLinked: false, password: '' }));
                        }}
                        placeholder="Nhập tên, email hoặc SĐT (tối thiểu 2 ký tự)..."
                      />
                      {customerResults.length > 0 && (
                        <div className="hp-customer-picks">
                          {customerResults.map((c) => (
                            <button key={c.id} type="button" onClick={() => selectCustomer(c)}>
                              #{c.id} · {c.fullName} ({c.email})
                            </button>
                          ))}
                        </div>
                      )}
                    </Field>
                    <Field label={form.promoteGoogleLinked ? 'Mật khẩu mới (bắt buộc với nick Google)' : 'Mật khẩu mới (tuỳ chọn)'}>
                      <div className="hp-sa-pass-wrap">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          name="promote_admin_password"
                          autoComplete="new-password"
                          value={form.password}
                          required={Boolean(form.promoteGoogleLinked)}
                          minLength={8}
                          maxLength={72}
                          placeholder="Tối thiểu 8 ký tự"
                          onChange={(e) => setForm((current) => ({ ...current, password: e.target.value }))}
                        />
                        <button
                          type="button"
                          className="hp-sa-pass-btn"
                          aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                          onClick={() => setShowPassword((v) => !v)}
                        >
                          {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </Field>
                  </>
                ) : (
                  <>
                    <div className="hp-sa-fields-2">
                      <Field label="Họ và tên">
                        <input
                          required
                          autoComplete="off"
                          minLength={2}
                          maxLength={120}
                          value={form.fullName}
                          placeholder="Nguyễn Văn A"
                          onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                        />
                      </Field>
                      <Field label="Số điện thoại (tuỳ chọn)">
                        <input
                          autoComplete="off"
                          maxLength={30}
                          value={form.phone}
                          placeholder="0901 234 567"
                          onChange={(e) => setForm({ ...form, phone: e.target.value })}
                        />
                      </Field>
                    </div>

                    <div className={form.mode === 'edit' && !isEditingSelf ? 'hp-sa-fields-2' : undefined}>
                      <Field label="Email đăng nhập">
                        <input
                          required
                          type="email"
                          name="admin_account_email"
                          autoComplete="off"
                          maxLength={190}
                          disabled={form.mode === 'edit'}
                          value={form.email}
                          placeholder="staff@haipremium.vn"
                          onChange={(e) => setForm({ ...form, email: e.target.value })}
                        />
                      </Field>
                      {form.mode === 'edit' && !isEditingSelf && (
                        <Field label="Trạng thái">
                          <select
                            value={form.status}
                            onChange={(e) => setForm({ ...form, status: e.target.value })}
                          >
                            <option value="active">Hoạt động</option>
                            <option value="blocked">Đã khóa</option>
                          </select>
                        </Field>
                      )}
                    </div>

                    <Field label={form.mode === 'edit' ? 'Mật khẩu mới (bỏ trống nếu giữ nguyên)' : 'Mật khẩu'}>
                      <div className="hp-sa-pass-wrap">
                        <input
                          required={form.mode === 'create'}
                          minLength={8}
                          maxLength={72}
                          type={showPassword ? 'text' : 'password'}
                          name="admin_account_password"
                          autoComplete="new-password"
                          value={form.password}
                          placeholder={form.mode === 'edit' ? '•••••••• (không bắt buộc)' : 'Tối thiểu 8 ký tự'}
                          onChange={(e) => setForm({ ...form, password: e.target.value })}
                        />
                        <button
                          type="button"
                          className="hp-sa-pass-btn"
                          aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                          onClick={() => setShowPassword((v) => !v)}
                        >
                          {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </Field>
                  </>
                )}

                {!isEditingSelf && (
                  <div className="hp-sa-role-picker">
                    <span className="hp-sa-role-picker__label">Vai trò quản trị</span>
                    <div className="hp-sa-role-cards">
                      <button
                        type="button"
                        className={`hp-sa-role-card ${!form.isSuperAdmin ? 'is-selected' : ''}`}
                        onClick={() =>
                          setForm((current) => ({
                            ...current,
                            isSuperAdmin: false,
                            adminPermissions: current.adminPermissions.length
                              ? current.adminPermissions
                              : ['dashboard', 'orders', 'services'],
                          }))
                        }
                      >

                        <div>
                          <strong>Admin phụ</strong>
                          <small>Giới hạn theo phân mục được cấp</small>
                        </div>
                      </button>

                      <button
                        type="button"
                        className={`hp-sa-role-card ${form.isSuperAdmin ? 'is-selected' : ''}`}
                        onClick={() =>
                          setForm((current) => ({
                            ...current,
                            isSuperAdmin: true,
                            adminPermissions: ADMIN_PERMISSIONS.map((p) => p.key),
                          }))
                        }
                      >

                        <div>
                          <strong>Super Admin</strong>
                          <small>Toàn quyền &amp; công tắc hệ thống</small>
                        </div>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column: Granular Permissions (or Super Admin Summary) */}
              {!isEditingSelf && (
                <div className="hp-sa-modal-col hp-sa-modal-col--right">
                  {form.isSuperAdmin ? (
                    <div className="hp-sa-super-box">
                      <strong>Toàn quyền Super Admin</strong>
                      <p>Tài khoản này có quyền truy cập toàn bộ 11 phân mục cửa hàng, quản lý phân quyền nhân sự, thu hồi phiên đăng nhập và bật/tắt công tắc khẩn cấp.</p>
                      <small>Lưu ý: Thao tác cấp quyền Super Admin yêu cầu xác nhận mật khẩu của bạn ở bước tiếp theo.</small>
                    </div>
                  ) : (
                    <div className="hp-sa-perms-panel">
                      <div className="hp-sa-perms-head">
                        <div>
                          <strong>Phạm vi quyền ({form.adminPermissions.length}/{ADMIN_PERMISSIONS.length})</strong>
                          <small>Chọn mẫu nhanh hoặc tích từng phân mục.</small>
                        </div>
                        <button
                          type="button"
                          className="hp-sa-select-all"
                          onClick={() =>
                            setForm((current) => ({
                              ...current,
                              adminPermissions:
                                current.adminPermissions.length === ADMIN_PERMISSIONS.length
                                  ? ['dashboard']
                                  : ADMIN_PERMISSIONS.map((p) => p.key),
                            }))
                          }
                        >
                          {form.adminPermissions.length === ADMIN_PERMISSIONS.length ? 'Thu gọn' : 'Chọn tất cả'}
                        </button>
                      </div>

                      <div className="hp-perm-presets">
                        {ADMIN_ROLE_PRESETS.filter((p) => !p.isSuperAdmin).map((preset) => {
                          const activePreset = !form.isSuperAdmin
                            && form.adminPermissions.length === preset.permissions.length
                            && preset.permissions.every((p) => form.adminPermissions.includes(p));
                          return (
                            <button
                              key={preset.key}
                              type="button"
                              className={activePreset ? 'is-active' : ''}
                              onClick={() => applyPreset(preset)}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>

                      <div className="hp-sa-perm-groups">
                        {PERMISSION_GROUPS.map((group) => (
                          <div key={group.label} className="hp-sa-perm-group">
                            <span>{group.label}</span>
                            <div className="hp-sa-perm-chips">
                              {group.keys.map((key) => {
                                const perm = ADMIN_PERMISSION_MAP[key];
                                if (!perm) return null;
                                const checked = form.adminPermissions.includes(key);
                                return (
                                  <label
                                    key={key}
                                    title={perm.desc}
                                    className={`hp-sa-perm-tile ${checked ? 'is-checked' : ''}`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => togglePerm(key)}
                                    />
                                    <strong>{perm.label}</strong>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </AdminCrudModal>
      )}

      {inspectingAdmin && (
        <AdminDialog
          ariaLabel={`Phạm vi quyền · ${inspectingAdmin.fullName}`}
          title={`Phạm vi quyền · ${inspectingAdmin.fullName}`}
          description={`${inspectingAdmin.email} · Đang cấp ${(inspectingAdmin.adminPermissions || []).length}/${ADMIN_PERMISSIONS.length} phân mục`}
          className="hp-perm-inspect-modal"
          onClose={() => setInspectingAdmin(null)}
          footer={(
            <>
              <div className="ao-detail-footer__left" />
              <div className="ao-detail-footer__right">
                <button type="button" className="ao-foot-btn ao-foot-btn--ghost" onClick={() => setInspectingAdmin(null)}>
                  Đóng
                </button>
                <button
                  type="button"
                  className="ao-foot-btn ao-foot-btn--primary"
                  onClick={() => {
                    const target = inspectingAdmin;
                    setInspectingAdmin(null);
                    openEdit(target);
                  }}
                >
                  Chỉnh sửa phân quyền
                </button>
              </div>
            </>
          )}
        >
          <div className="hp-perm-inspect__body">
            <div className="hp-perm-inspect-grid">
              {ADMIN_PERMISSIONS.map((perm) => {
                const granted = (inspectingAdmin.adminPermissions || []).includes(perm.key);
                return (
                  <div key={perm.key} className={`hp-perm-inspect-item ${granted ? 'is-granted' : 'is-denied'}`}>
                    <span className="hp-perm-inspect-status">{granted ? 'Đã cấp' : 'Chưa cấp'}</span>
                    <div>
                      <strong>{perm.label}</strong>
                      <small>{perm.desc}</small>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </AdminDialog>
      )}

      {stepUp && (
        <StepUpPasswordModal
          title={stepUp.title}
          description={stepUp.description}
          confirmLabel={stepUp.confirmLabel}
          error={stepUpError}
          busy={stepUpBusy}
          onClose={() => setStepUp(null)}
          onConfirm={handleStepUpConfirm}
        />
      )}
    </div>
  );
}
