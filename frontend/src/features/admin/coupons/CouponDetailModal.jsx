import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, Check, Copy, Eye, EyeOff, Pencil, Tag, X } from 'lucide-react';

import { formatCurrency } from "../../catalog/productData";

import { useModalFocus } from '../shared/Shared';
import { couponStatus, formatCouponDate, formatDiscountValue } from './coupons.helpers.js';

export default function CouponDetailModal({ item, onClose, onEdit, onToggle, onCopy, copiedCode }) {
  const modalRef = useRef(null);
  useModalFocus(modalRef, onClose, false);

  const status = couponStatus(item);
  const isActive = status.key === 'active';

  return createPortal(
    <div className="admin-modal-backdrop" onClick={onClose}>
      <section
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Chi tiết mã giảm giá ${item.code}`}
        tabIndex={-1}
        className="admin-panel admin-crud-modal ao-detail-modal ap-detail-modal"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="admin-panel__head admin-modal-head ao-detail-modal__head">
          <div className="ao-detail-modal__title">
            <div className="ao-detail-modal__code-row">
              <h2>Chi tiết mã giảm giá</h2>
              <span className={`status-badge ${isActive ? 'status-badge--completed' : status.key === 'disabled' ? 'status-badge--cancelled' : 'status-badge--pending'}`}>
                {status.label}
              </span>
            </div>
            <div className="ao-detail-modal__sub">
              <code>{item.code}</code>
              <button
                type="button"
                className="ao-copy-btn"
                onClick={() => onCopy(item.code)}
                title="Sao chép mã giảm giá"
              >
                {copiedCode === item.code ? <Check size={13} /> : <Copy size={13} />}
                {copiedCode === item.code ? 'Đã chép' : 'Chép mã'}
              </button>
            </div>
          </div>
          <button type="button" className="admin-modal-close" aria-label="Đóng" title="Đóng" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="ao-detail-body">
          <div className="ao-detail-card">
            <div className="ao-detail-card__head">
              <Tag size={15} />
              <h3>Giá trị &amp; điều kiện</h3>
            </div>
            <dl className="ao-detail-meta">
              <div>
                <dt>Loại giảm</dt>
                <dd>{item.discountType === 'PERCENTAGE' ? 'Theo phần trăm' : 'Số tiền cố định'}</dd>
              </div>
              <div>
                <dt>Mức giảm</dt>
                <dd className="ap-price-dd">{formatDiscountValue(item)}</dd>
              </div>
              <div>
                <dt>Đơn tối thiểu</dt>
                <dd>{formatCurrency(item.minimumOrderValue || 0)}</dd>
              </div>
              <div>
                <dt>Giảm tối đa</dt>
                <dd>{Number(item.maximumDiscount || 0) > 0 ? formatCurrency(item.maximumDiscount) : 'Không giới hạn'}</dd>
              </div>
            </dl>
          </div>

          <div className="ao-detail-card">
            <div className="ao-detail-card__head">
              <Calendar size={15} />
              <h3>Giới hạn &amp; hiệu lực</h3>
            </div>
            <dl className="ao-detail-meta">
              <div>
                <dt>Tổng lượt dùng</dt>
                <dd>{Number(item.usageLimit)>0 ? `${item.usedCount || 0}/${item.usageLimit} lượt` : 'Không giới hạn'}</dd>
              </div>
              <div>
                <dt>Mỗi khách tối đa</dt>
                <dd>{item.usageLimitPerUser || 1} lượt</dd>
              </div>
              <div>
                <dt>Ngày bắt đầu</dt>
                <dd>{formatCouponDate(item.startDate)}</dd>
              </div>
              <div>
                <dt>Ngày kết thúc</dt>
                <dd>{formatCouponDate(item.endDate)}</dd>
              </div>
            </dl>
            {item.description && (
              <div className="ap-detail-block">
                <small>Mô tả mã</small>
                <p>{item.description}</p>
              </div>
            )}
          </div>
        </div>

        <div className="ao-detail-footer">
          <div className="ao-detail-footer__left">
            <button
              type="button"
              className={`ao-foot-btn ${item.isActive ? 'ao-foot-btn--danger' : 'ao-foot-btn--ghost'} pressable`}
              onClick={() => onToggle(item)}
            >
              {item.isActive ? <EyeOff size={14} /> : <Eye size={14} />}
              {item.isActive ? 'Tắt mã' : 'Bật lại mã'}
            </button>
          </div>
          <div className="ao-detail-footer__right">
            <button type="button" className="ao-foot-btn ao-foot-btn--primary pressable" onClick={() => onEdit(item)}>
              <Pencil size={14} /> Chỉnh sửa
            </button>
          </div>
        </div>
      </section>
    </div>,
    document.body,
  );
}
