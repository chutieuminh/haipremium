import { ServerPagination } from '../shared/ServerPagination.jsx';
import { useEffect, useMemo, useState } from 'react';


import { api } from "../../../services/api/client";
import { extractApiError, isValidPhone, normalizePhone, utf8ByteLength } from "../../auth/authValidation";

import { confirmAction } from '../shared/confirmAction';
import { AdminActionMenu, AdminCrudModal, AdminSearchInput, Field } from '../shared/Shared';
import { formatUserDate } from './users.helpers.js';
import UserDetailModal from './UserDetailModal.jsx';

export function UsersAdminCrud({ serverMeta,serverLoading,setServerPage,setServerQuery,data = [], reload, notify }) {
  const initial = { fullName: '', email: '', phone: '', password: '', status: 'active' };
  const [form, setForm] = useState(initial);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery,setSearchQuery]=useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [busyId, setBusyId] = useState(null);

  const stats = useMemo(() => {
    if(serverMeta?.summary) return serverMeta.summary;
    const sevenDaysAgo = Date.now() - 7 * 86400000;
    let active = 0;
    let blocked = 0;
    let withPhone = 0;
    let recent = 0;
    for (const user of data) {
      if (user.status === 'active') active += 1;
      else blocked += 1;
      if (user.phone && String(user.phone).trim()) withPhone += 1;
      if (user.createdAt && new Date(user.createdAt).getTime() >= sevenDaysAgo) recent += 1;
    }
    return { total: data.length, active, blocked, withPhone, recent };
  }, [data,serverMeta]);

  useEffect(() => {
    const t = setTimeout(() => setServerQuery?.(statusFilter, sortBy, searchQuery.trim()), 180);
    return () => clearTimeout(t);
  }, [statusFilter, sortBy, searchQuery, setServerQuery]);
  const pageRows = data;
  const pageControls = <ServerPagination meta={serverMeta} loading={serverLoading} onPage={setServerPage} />;

  const reset = () => {
    setEditing(null);
    setViewing(null);
    setFormOpen(false);
    setForm(initial);
  };

  const create = () => {
    setEditing(null);
    setViewing(null);
    setForm(initial);
    setFormOpen(true);
  };

  const view = (user) => {
    setViewing(user);
    setEditing(null);
    setFormOpen(false);
  };

  const edit = (user) => {
    setEditing(user);
    setViewing(null);
    setFormOpen(true);
    setForm({
      fullName: user.fullName || '',
      email: user.email || '',
      phone: user.phone || '',
      password: '',
      status: user.status || 'active',
    });
  };

  const submit = async (event) => {
    event.preventDefault();
    const fullName = String(form.fullName || '').trim();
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
    if ((!editing || rawPassword.length > 0) && (rawPassword.length < 8 || utf8ByteLength(rawPassword) > 72)) {
      notify('Mật khẩu phải từ 8 ký tự và tối đa 72 byte.', 'error');
      return;
    }
    try {
      const base = {
        fullName,
        email: String(form.email || '').trim().toLowerCase(),
        phone,
        status: form.status,
      };
      const payloadBody = !editing || rawPassword.length > 0
        ? { ...base, password: rawPassword }
        : base;
      const payload = editing
        ? await api.put(`/admin/users/${editing.id}`, payloadBody, { auth: true })
        : await api.post('/admin/users', payloadBody, { auth: true });
      notify(payload.message);
      reset();
      await reload();
    } catch (error) {
      notify(extractApiError(error), 'error');
    }
  };

  const toggle = async (user) => {
    const nextStatus = user.status === 'active' ? 'blocked' : 'active';
    if (nextStatus === 'blocked') {
      const ok = await confirmAction(
        `Khóa tài khoản ${user.fullName || user.email}? Mọi phiên đăng nhập hiện tại của khách sẽ bị thu hồi ngay.`,
        { title: 'Xác nhận khóa tài khoản', confirmLabel: 'Khóa tài khoản', danger: true },
      );
      if (!ok) return;
    }
    setBusyId(user.id);
    try {
      const payload = await api.put(`/admin/users/${user.id}/status`, { status: nextStatus }, { auth: true });
      notify(payload.message);
      setViewing((current) => (current?.id === user.id ? { ...current, status: nextStatus } : current));
      await reload();
    } catch (error) {
      notify(extractApiError(error), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (user) => {
    const ok = await confirmAction(
      `Xóa vĩnh viễn tài khoản ${user.fullName || user.email}? Chỉ xóa được tài khoản chưa phát sinh đơn hàng hoặc hỗ trợ; thao tác này không thể hoàn tác.`,
      { title: 'Xác nhận xóa tài khoản', confirmLabel: 'Xóa vĩnh viễn', danger: true },
    );
    if (!ok) return;
    setBusyId(user.id);
    try {
      const payload = await api.delete(`/admin/users/${user.id}`, { auth: true });
      notify(payload.message);
      setViewing((current) => (current?.id === user.id ? null : current));
      await reload();
    } catch (error) {
      notify(extractApiError(error), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const kpiCards = [
    {
      key: 'all',
      tone: 'brand',
      label: 'Tổng khách hàng',
      value: stats.total,
      sub: 'Tài khoản đã đăng ký',
    },
    {
      key: 'active',
      tone: 'emerald',
      label: 'Hoạt động',
      value: stats.active,
      sub: 'Có thể đặt hàng bình thường',
    },
    {
      key: 'blocked',
      tone: 'amber',
      label: 'Đã khóa',
      value: stats.blocked,
      sub: stats.blocked > 0 ? 'Tạm ngừng truy cập' : 'Không có tài khoản khóa',
    },
    {
      key: 'recent',
      tone: 'sky',
      label: 'Mới trong 7 ngày',
      value: stats.recent,
      sub: `${stats.withPhone} khách có SĐT`,
    },
  ];

  const filterTabs = [
    ['all', 'Tất cả', stats.total],
    ['active', 'Hoạt động', stats.active],
    ['blocked', 'Đã khóa', stats.blocked],
  ];

  return (
    <>
      <div className="ap-workspace">
        <div className="ao-kpi-grid">
          {kpiCards.map((card) => {
            const clickable = card.key !== 'recent';
            const selected = clickable && statusFilter === card.key;
            return (
              <article
                key={card.key}
                className={`ao-kpi-card ao-kpi-card--${card.tone} ${clickable ? '' : 'is-static'} ${selected ? 'is-selected' : ''}`}
                role={clickable ? 'button' : undefined}
                tabIndex={clickable ? 0 : undefined}
                onClick={clickable ? () => setStatusFilter(card.key) : undefined}
                onKeyDown={clickable ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setStatusFilter(card.key);
                  }
                } : undefined}
              >
                <div className="ao-kpi-card__body">
                  <small>{card.label}</small>
                  <strong>{card.value}</strong>
                  <span>{card.sub}</span>
                </div>
              </article>
            );
          })}
        </div>

        <section className="admin-panel ao-panel">
          <div className="admin-panel__head ao-panel__head">
            <div>
              <h2>Danh sách khách hàng</h2>
              <p>Nhấn vào bất kỳ khách hàng nào để xem chi tiết, chỉnh sửa hoặc khóa/mở khóa nhanh.</p>
            </div>
            <button className="button button--primary pressable" type="button" onClick={create}>
              Thêm khách hàng
            </button>
          </div>

          <div className="ao-toolbar ap-toolbar">
            <div className="sp-filter-pills" role="tablist" aria-label="Lọc trạng thái khách hàng">
              {filterTabs.map(([key, label, count]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === key}
                  className={statusFilter === key ? 'is-active' : ''}
                  onClick={() => setStatusFilter(key)}
                >
                  {label}
                  <span>{count}</span>
                </button>
              ))}
            </div>

            <div className="ap-toolbar__right">
              <AdminSearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Tìm tên, email, SĐT..."
                ariaLabel="Tìm khách hàng"
              />
              <label className="ao-sort-select">
                <span>Sắp xếp</span>
                <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Sắp xếp khách hàng">
                  <option value="newest">Mới đăng ký nhất</option>
                  <option value="oldest">Cũ nhất trước</option>
                  <option value="name">Họ tên A → Z</option>
                  <option value="id">ID tăng dần</option>
                </select>
              </label>
            </div>
          </div>

          {pageRows.length === 0 ? (
            <div className="admin-empty-box">

              <strong>Không tìm thấy khách hàng phù hợp</strong>
              <span>Thử thay đổi bộ lọc trạng thái hoặc thêm tài khoản mới.</span>
            </div>
          ) : (
            <div className="ap-table-wrap ap-table-wrap--standalone">
              <div className="ap-table-head">
                <span>Khách hàng</span>
                <span>Liên hệ &amp; ngày tạo</span>
                <span>Trạng thái</span>
                <span>Thao tác</span>
              </div>
              <div className="ap-rows">
                {pageRows.map((user) => {
                  const isActive = user.status === 'active';
                  const isBusy = busyId === user.id;

                  return (
                    <article
                      key={user.id}
                      className={`ap-row ${isActive ? '' : 'is-hidden'}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => view(user)}
                      onKeyDown={(event) => {
                        if (event.target !== event.currentTarget) return;
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          view(user);
                        }
                      }}
                    >
                      <div className="apk-cell-name">
                        <div className="ap-cell-product__title">
                          <strong title={user.fullName}>{user.fullName || 'Khách hàng'}</strong>
                          <span className="ap-badge-pill">#{user.id}</span>
                        </div>
                        <small className="au-inline-meta" title={user.email}>
                           <span>{user.email}</span>
                        </small>
                      </div>

                      <div className="ap-cell-price">
                        <div className="au-inline-meta au-inline-meta--strong">
                           <span>{user.phone || 'Chưa cập nhật'}</span>
                        </div>
                        <small>Tạo ngày {formatUserDate(user.createdAt)}</small>
                      </div>

                      <div className="ap-cell-status">
                        <span className={`status-badge ${isActive ? 'status-badge--completed' : 'status-badge--cancelled'}`}>
                          {isActive ? 'Hoạt động' : 'Đã khóa'}
                        </span>
                      </div>

                      <div className="ap-cell-actions" onClick={(event) => event.stopPropagation()}>
                        <button
                          type="button"
                          className={`ao-quick-btn ${isActive ? 'ao-quick-btn--view' : 'ao-quick-btn--confirm'} pressable`}
                          disabled={isBusy}
                          onClick={() => toggle(user)}
                        >

                          {isActive ? 'Khóa' : 'Mở'}
                        </button>

                        <AdminActionMenu
                          items={[
                            { label: 'Xem thông tin',  onClick: () => view(user) },
                            { label: 'Sửa', onClick: () => edit(user) },
                            { label: isActive ? 'Khóa tài khoản' : 'Mở khóa', onClick: () => toggle(user) },
                            { label: 'Xóa tài khoản', danger: true, onClick: () => remove(user) },
                          ]}
                        />
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        {pageControls}
        </section>
      </div>

      {viewing && (
        <UserDetailModal
          user={viewing}
          busy={busyId === viewing.id}
          notify={notify}
          onNoteSaved={() => void reload()}
          onClose={() => setViewing(null)}
          onEdit={edit}
          onToggle={toggle}
          onDelete={remove}
        />
      )}

      {formOpen && (
        <AdminCrudModal
          title={editing ? 'Chỉnh sửa khách hàng' : 'Thêm khách hàng mới'}
          description={editing ? `Đang cập nhật tài khoản #${editing.id} (${editing.email})` : 'Tạo tài khoản khách hàng mới trong hệ thống.'}
          submitLabel={editing ? 'Lưu thay đổi' : 'Thêm khách hàng'}
          className="ao-order-crud-modal ap-crud-modal"
          onClose={reset}
          onSubmit={submit}
        >
          <div className="ap-modal-content">
            <div className="ap-tab-pane">
              <div className="ap-inline-2">
                <Field label="Họ và tên">
                  <input
                    required
                    minLength={2}
                    maxLength={120}
                    value={form.fullName}
                    placeholder="Nguyễn Văn A"
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  />
                </Field>
                <Field label="Số điện thoại">
                  <input
                    maxLength={30}
                    value={form.phone}
                    placeholder="09xx xxx xxx"
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </Field>
              </div>

              <div className="ap-inline-2">
                <Field label="Email">
                  <input
                    required
                    type="email"
                    maxLength={190}
                    value={form.email}
                    placeholder="khachhang@email.com"
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </Field>
                <Field label="Trạng thái tài khoản">
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                  >
                    <option value="active">Hoạt động</option>
                    <option value="blocked">Đã khóa</option>
                  </select>
                </Field>
              </div>

              <Field label={editing ? 'Mật khẩu mới (bỏ trống nếu giữ nguyên)' : 'Mật khẩu'}>
                <input
                  required={!editing}
                  minLength={8}
                  maxLength={72}
                  type="password"
                  value={form.password}
                  placeholder={editing ? '•••••••• (không bắt buộc)' : 'Nhập mật khẩu tối thiểu 8 ký tự'}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </Field>
            </div>
          </div>
        </AdminCrudModal>
      )}
    </>
  );
}
