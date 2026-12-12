import { useEffect, useState } from 'react';
import { ServerPagination } from '../shared/ServerPagination.jsx';
import { api } from '../../../services/api/client';
import { extractApiError } from '../../auth/authValidation';
import { formatCurrency } from '../../catalog/productData';
import { formatServiceDate } from '../../services/serviceRecords';
import { AdminDialog, AdminStateBox } from '../shared/Shared';

export default function UserDetailModal({ user, busy = false, notify, onNoteSaved, onClose, onEdit, onToggle, onDelete }) {
  const isActive = user.status === 'active';
  const [overview, setOverview] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [error, setError] = useState('');
  const [note, setNote] = useState(user.internalNote || '');
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(1);

  const load = async () => {
    setOverviewLoading(true);
    try {
      const p = await api.get(`/admin/users/${user.id}/overview?page=${page}`, { auth: true });
      setOverview(p.data);
      setNote(p.data.user.internalNote || '');
      setError('');
    } catch (e) {
      setError(extractApiError(e));
    } finally {
      setOverviewLoading(false);
    }
  };

  useEffect(() => {
    let live = true;
    setOverviewLoading(true);
    api.get(`/admin/users/${user.id}/overview?page=${page}`, { auth: true })
      .then((p) => {
        if (live) {
          setOverview(p.data);
          setNote(p.data.user.internalNote || '');
          setError('');
        }
      })
      .catch((e) => {
        if (live) setError(extractApiError(e));
      })
      .finally(() => {
        if (live) setOverviewLoading(false);
      });
    return () => { live = false; };
  }, [user.id, page]);

  const save = async () => {
    setSaving(true);
    try {
      await api.put(`/admin/users/${user.id}`, { internalNote: note }, { auth: true });
      await load();
      onNoteSaved?.();
      notify?.('Đã lưu ghi chú nội bộ.');
    } catch (e) {
      const msg = extractApiError(e);
      setError(msg);
      notify?.(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const headerContent = (
    <div className="ao-detail-modal__title">
      <div className="ao-detail-modal__code-row">
        <h2>{user.fullName || 'Khách hàng'}</h2>
        <span className={`status-badge ${isActive ? 'status-badge--completed' : 'status-badge--cancelled'}`}>
          {isActive ? 'Hoạt động' : 'Đã khóa'}
        </span>
      </div>
      <p className="ap-detail-head__sub">
        ID #{user.id} · {user.email}
      </p>
    </div>
  );

  const footer = (
    <>
      <div className="ao-detail-footer__left">
        {onDelete && (
          <button
            type="button"
            className="ao-foot-btn ao-foot-btn--danger"
            disabled={busy}
            onClick={() => onDelete(user)}
          >
            Xóa tài khoản
          </button>
        )}
      </div>
      <div className="ao-detail-footer__right">
        <button
          type="button"
          className="ao-foot-btn ao-foot-btn--ghost"
          disabled={busy}
          onClick={() => onToggle(user)}
        >
          {isActive ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
        </button>
        <button type="button" className="ao-foot-btn ao-foot-btn--primary" disabled={busy} onClick={() => onEdit(user)}>
          Chỉnh sửa
        </button>
      </div>
    </>
  );

  return (
    <AdminDialog
      ariaLabel={`Thông tin khách hàng ${user.fullName || user.email}`}
      headerContent={headerContent}
      className="ap-detail-modal"
      onClose={onClose}
      busy={busy || saving}
      footer={footer}
    >
      <div className="ao-detail-body">
        <div className="ao-detail-card">
          <div className="ao-detail-card__head">
            <h3>Thông tin liên hệ</h3>
          </div>
          <dl className="ao-detail-meta">
            <div>
              <dt>ID khách hàng</dt>
              <dd>#{user.id}</dd>
            </div>
            <div>
              <dt>Họ và tên</dt>
              <dd>{user.fullName || '—'}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{user.email || '—'}</dd>
            </div>
            <div>
              <dt>Điện thoại</dt>
              <dd>{user.phone || 'Chưa cập nhật'}</dd>
            </div>
          </dl>
        </div>

        <div className="ao-detail-card">
          <div className="ao-detail-card__head">
            <h3>Trạng thái tài khoản</h3>
          </div>
          <dl className="ao-detail-meta">
            <div>
              <dt>Tình trạng</dt>
              <dd>{isActive ? 'Hoạt động' : 'Đã khóa'}</dd>
            </div>
            <div>
              <dt>Ngày đăng ký</dt>
              <dd>{user.createdAt ? new Date(user.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '—'}</dd>
            </div>
            <div>
              <dt>Vai trò</dt>
              <dd>Khách hàng</dd>
            </div>
          </dl>
        </div>

        <div className="ao-detail-card ao-detail-card--full hp-admin-extension">
          <div className="ao-detail-card__head">
            <h3>Hồ sơ kinh doanh</h3>
          </div>
          {error && <AdminStateBox variant="error" message={error} actionLabel="Thử lại" onAction={load} />}
          {overviewLoading && !overview && !error && <AdminStateBox variant="loading" compact />}
          {overview && (
            <>
              <div className="hp-admin-metrics">
                <div>Tổng đơn<strong>{overview.orderCount}</strong></div>
                <div>Chi tiêu<strong>{formatCurrency(overview.spent)}</strong></div>
              </div>

              <h4 className="hp-admin-section-title">Đơn hàng gần đây</h4>
              {overview.orders?.length > 0 ? (
                <div>
                  {overview.orders.map((o) => (
                    <div className="hp-admin-line" key={o.id}>
                      <span><code>{o.orderCode}</code> · {o.statusLabel}</span>
                      <strong>{formatCurrency(o.total)}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="ao-detail-empty">Chưa có đơn hàng nào.</p>
              )}
              <ServerPagination meta={overview.orderPagination} loading={overviewLoading} onPage={setPage} />

              <h4 className="hp-admin-section-title">Dịch vụ hiện tại</h4>
              {overview.services?.length > 0 ? (
                <div>
                  {overview.services.map((s) => (
                    <div className="hp-admin-line" key={s.id}>
                      <span>{s.productName} · {s.packageName}</span>
                      <strong>{s.expiresAt ? formatServiceDate(s.expiresAt) : 'Chưa xác nhận hạn'}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="ao-detail-empty">Chưa có dịch vụ đang hoạt động.</p>
              )}
            </>
          )}
          <label className="form-field">
            <span>Ghi chú nội bộ</span>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={5000} placeholder="Ghi chú riêng cho quản trị viên..." />
          </label>
          <div className="hp-admin-note-actions">
            <button type="button" className="ao-foot-btn ao-foot-btn--primary" disabled={saving || !overview} onClick={save}>
              {saving ? 'Đang lưu...' : 'Lưu ghi chú'}
            </button>
          </div>
        </div>
      </div>
    </AdminDialog>
  );
}
