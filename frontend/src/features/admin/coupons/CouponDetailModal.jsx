import { Check, Copy } from 'lucide-react';

import { formatCurrency } from "../../catalog/productData";

import { AdminDialog } from '../shared/Shared';
import { couponStatus, formatCouponDate, formatDiscountValue, getCouponBadgeClass } from './coupons.helpers.js';

export default function CouponDetailModal({ item, busy = false, onClose, onEdit, onToggle, onCopy, copiedCode }) {
  const status = couponStatus(item);

  const headerContent = (
    <div className="ao-detail-modal__title">
      <div className="ao-detail-modal__code-row">
        <h2>Chi tiết mã giảm giá</h2>
        <span className={getCouponBadgeClass(status.key)}>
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
  );

  const footer = (
    <>
      <div className="ao-detail-footer__left" />
      <div className="ao-detail-footer__right">
        <button
          type="button"
          className="ao-foot-btn ao-foot-btn--ghost"
          disabled={busy}
          onClick={() => onToggle(item)}
        >
          {item.isActive ? 'Tắt mã' : 'Bật lại mã'}
        </button>
        <button type="button" className="ao-foot-btn ao-foot-btn--primary" disabled={busy} onClick={() => onEdit(item)}>
          Chỉnh sửa
        </button>
      </div>
    </>
  );

  return (
    <AdminDialog
      ariaLabel={`Chi tiết mã giảm giá ${item.code}`}
      headerContent={headerContent}
      className="ap-detail-modal"
      onClose={onClose}
      busy={busy}
      footer={footer}
    >
      <div className="ao-detail-body">
        <div className="ao-detail-card">
          <div className="ao-detail-card__head">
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
            <h3>Giới hạn &amp; hiệu lực</h3>
          </div>
          <dl className="ao-detail-meta">
            <div>
              <dt>Tổng lượt dùng</dt>
              <dd>{Number(item.usageLimit) > 0 ? `${item.usedCount || 0}/${item.usageLimit} lượt` : 'Không giới hạn'}</dd>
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
    </AdminDialog>
  );
}
