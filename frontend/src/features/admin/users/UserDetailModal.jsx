import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { Lock, Pencil, ShieldCheck, Unlock, UserRound, X } from 'lucide-react';

import { useModalFocus } from '../shared/Shared';

export default function UserDetailModal({ user, onClose, onEdit, onToggle }) {
  const modalRef = useRef(null);
  useModalFocus(modalRef, onClose, false);

  const isActive = user.status === 'active';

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
              <UserRound size={15} />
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
              <ShieldCheck size={15} />
              <h3>Trạng thái tài khoản</h3>
            </div>
            <dl className="ao-detail-meta">
              <div>
                <dt>Tình trạng</dt>
                <dd>{isActive ? 'Đang hoạt động' : 'Đã bị khóa'}</dd>
              </div>
              <div>
                <dt>Ngày đăng ký</dt>
                <dd>{user.createdAt ? new Date(user.createdAt).toLocaleString('vi-VN') : '-'}</dd>
              </div>
              <div>
                <dt>Vai trò</dt>
                <dd>{user.role === 'admin' ? 'Quản trị viên' : 'Khách hàng'}</dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="ao-detail-footer">
          <div className="ao-detail-footer__left">
            <button
              type="button"
              className={`ao-foot-btn ${isActive ? 'ao-foot-btn--danger' : 'ao-foot-btn--ghost'} pressable`}
              onClick={() => onToggle(user)}
            >
              {isActive ? <Lock size={14} /> : <Unlock size={14} />}
              {isActive ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
            </button>
          </div>
          <div className="ao-detail-footer__right">
            <button type="button" className="ao-foot-btn ao-foot-btn--primary pressable" onClick={() => onEdit(user)}>
              <Pencil size={14} /> Chỉnh sửa
            </button>
          </div>
        </div>
      </section>
    </div>,
    document.body,
  );
}
