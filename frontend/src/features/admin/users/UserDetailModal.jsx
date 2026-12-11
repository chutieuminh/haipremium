import { useRef, useEffect, useState } from 'react';
import { ServerPagination } from '../shared/ServerPagination';
import { api } from '../../../services/api/client';
import { formatCurrency } from '../../catalog/productData';
import { formatServiceDate } from '../../services/serviceRecords';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

import { useModalFocus } from '../shared/Shared';

const SUPPORT_STATUS_LABELS = {
  open: 'Chờ xử lý',
  in_progress: 'Đang xử lý',
  resolved: 'Đã giải quyết',
  closed: 'Đã đóng',
};

export default function UserDetailModal({ user, busy = false, notify, onNoteSaved, onClose, onEdit, onToggle, onDelete }) {
  const modalRef = useRef(null);
  useModalFocus(modalRef, onClose, false);

  const isActive = user.status === 'active';
  const [overview,setOverview]=useState(null),[error,setError]=useState(''),[note,setNote]=useState(user.internalNote||''),[saving,setSaving]=useState(false),[page,setPage]=useState(1);
  const load=()=>api.get('/admin/users/'+user.id+'/overview?page='+page,{auth:true}).then(p=>{setOverview(p.data);setNote(p.data.user.internalNote||'');setError('');}).catch(e=>setError(e.message));
  useEffect(()=>{let live=true;api.get('/admin/users/'+user.id+'/overview?page='+page,{auth:true}).then(p=>{if(live){setOverview(p.data);setNote(p.data.user.internalNote||'');}}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[user.id,page]);
  const save=async()=>{setSaving(true);try{await api.put('/admin/users/'+user.id,{internalNote:note},{auth:true});await load();onNoteSaved?.();notify?.('Đã lưu ghi chú nội bộ.');}catch(e){setError(e.message);notify?.(e.message,'error');}finally{setSaving(false);}};


  return createPortal(
    <div className="admin-modal-backdrop" onClick={onClose}>
      <section
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Thông tin khách hàng ${user.fullName || user.email}`}
        tabIndex={-1}
        className="admin-panel admin-crud-modal ao-detail-modal ap-detail-modal"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="admin-panel__head admin-modal-head ao-detail-modal__head">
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
          <button type="button" className="admin-modal-close" aria-label="Đóng" title="Đóng" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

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
                <dd>{user.fullName || '-'}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{user.email || '-'}</dd>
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
                <dd>{isActive ? 'Đang hoạt động' : 'Đã bị khóa'}</dd>
              </div>
              <div>
                <dt>Ngày đăng ký</dt>
                <dd>{user.createdAt ? new Date(user.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '-'}</dd>
              </div>
              <div>
                <dt>Vai trò</dt>
                <dd>Khách hàng</dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="ao-detail-card hp-admin-extension">
          <div className="ao-detail-card__head">

            <h3>Hồ sơ kinh doanh</h3>
          </div>
          {error && <p role="alert">{error}</p>}
          {!overview && !error && <p className="hp-admin-muted">Đang tải...</p>}
          {overview && (
            <>
              <div className="hp-admin-metrics">
                <div>Tổng đơn<strong>{overview.orderCount}</strong></div>
                <div>Chi tiêu<strong>{formatCurrency(overview.spent)}</strong></div>
                <div>Hỗ trợ<strong>{overview.supportCount}</strong></div>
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
                <p className="hp-admin-muted">Chưa có đơn hàng nào.</p>
              )}
              <ServerPagination meta={overview.orderPagination} onPage={setPage} />

              <h4 className="hp-admin-section-title">Hỗ trợ &amp; bảo hành gần đây</h4>
              {overview.supportHistory?.length > 0 ? (
                <div>
                  {overview.supportHistory.map((t) => (
                    <div className="hp-admin-line" key={t.id}>
                      <span>{t.subject}</span>
                      <small>{SUPPORT_STATUS_LABELS[t.status] || t.status}</small>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="hp-admin-muted">Chưa có yêu cầu hỗ trợ nào.</p>
              )}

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
                <p className="hp-admin-muted">Chưa có dịch vụ đang hoạt động.</p>
              )}
            </>
          )}
          <label className="form-field">
            <span>Ghi chú nội bộ</span>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={5000} placeholder="Ghi chú riêng cho quản trị viên..." />
          </label>
          <div className="hp-admin-note-actions">
            <button type="button" className="button button--primary pressable" disabled={saving || !overview} onClick={save}>
              {saving ? 'Đang lưu...' : 'Lưu ghi chú'}
            </button>
          </div>
        </div>
        <div className="ao-detail-footer">
          <div className="ao-detail-footer__left">
            <button
              type="button"
              className="ao-foot-btn ao-foot-btn--ghost pressable"
              disabled={busy}
              onClick={() => onToggle(user)}
            >

              {isActive ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
            </button>
            {onDelete && (
              <button
                type="button"
                className="ao-foot-btn ao-foot-btn--danger pressable"
                disabled={busy}
                onClick={() => onDelete(user)}
              >
                 Xóa tài khoản
              </button>
            )}
          </div>
          <div className="ao-detail-footer__right">
            <button type="button" className="ao-foot-btn ao-foot-btn--primary pressable" disabled={busy} onClick={() => onEdit(user)}>
               Chỉnh sửa
            </button>
          </div>
        </div>
      </section>
    </div>,
    document.body,
  );
}
