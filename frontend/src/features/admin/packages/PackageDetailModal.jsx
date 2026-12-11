import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { Eye, EyeOff, FileText, Pencil, Tag, Trash2, X } from 'lucide-react';
import { assetUrl } from "../../../services/api/client";
import { formatCurrency } from "../../catalog/productData";
import { warrantyLabel } from '../../catalog/packageDisplay';
import DescriptionText from '../../catalog/DescriptionText';

import { useModalFocus } from '../shared/Shared';
import { calcDiscountPercent } from './packages.helpers.js';

export default function PackageDetailModal({ item, onClose, onEdit, onToggle, onDelete }) {
  const modalRef = useRef(null);
  useModalFocus(modalRef, onClose, false);

  const isActive = item.isActive !== false;
  const components = Array.isArray(item.components) ? item.components : [];
  const discountPct = calcDiscountPercent(item.originalPrice, item.salePrice);

  return createPortal(
    <div className="admin-modal-backdrop" onClick={onClose}>
      <section
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Chi tiết gói ${item.name}`}
        tabIndex={-1}
        className="admin-panel admin-crud-modal ao-detail-modal ap-detail-modal"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="admin-panel__head admin-modal-head ao-detail-modal__head">
          <div className="ap-detail-head">
            {item.product?.logo && (
              <img src={assetUrl(item.product.logo)} alt="" className="ap-detail-head__logo" />
            )}
            <div className="ap-detail-head__copy">
              <div className="ao-detail-modal__code-row">
                <h2>{item.name}</h2>
                <span className={`status-badge ${isActive ? 'status-badge--completed' : 'status-badge--cancelled'}`}>
                  {isActive ? 'Đang bật' : 'Đã ẩn'}
                </span>
                {components.length > 0 && (
                  <span className="ap-badge-pill">Combo {components.length} gói</span>
                )}
              </div>
              <p className="ap-detail-head__sub">
                {item.product?.name || 'Chưa gắn sản phẩm'} · {item.duration || '-'} · {item.accountType || '-'}
              </p>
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
              <h3>Thông tin &amp; giá bán</h3>
            </div>
            <dl className="ao-detail-meta">
              <div>
                <dt>Sản phẩm</dt>
                <dd>{item.product?.name || 'Chưa gắn sản phẩm'}</dd>
              </div>
              <div>
                <dt>Thời hạn</dt>
                <dd>{item.duration || '-'}</dd>
              </div>
              <div>
                <dt>Loại tài khoản</dt>
                <dd>{item.accountType || '-'}</dd>
              </div>
              <div>
                <dt>Giá bán</dt>
                <dd className="ap-price-dd">{formatCurrency(item.salePrice)}</dd>
              </div>
              {Number(item.originalPrice || 0) > Number(item.salePrice || 0) && (
                <div>
                  <dt>Giá gốc</dt>
                  <dd className="ap-orig-dd">
                    {formatCurrency(item.originalPrice)}
                    {discountPct > 0 ? ` (-${discountPct}%)` : ''}
                  </dd>
                </div>
              )}
              <div>
                <dt>Bảo hành</dt>
                <dd>{warrantyLabel(item)}</dd>
              </div>
            </dl>
          </div>

          <div className="ao-detail-card">
            <div className="ao-detail-card__head">
              <FileText size={15} />
              <h3>Mô tả &amp; thành phần combo</h3>
            </div>

            {components.length > 0 && (
              <div className="ao-detail-combo-box">
                <span className="ao-detail-combo-label">
                  Gồm {components.length} gói thành phần
                </span>
                <ul className="ao-detail-combo-list">
                  {components.map((component, idx) => (
                    <li key={`${component.packageId || idx}-${component.packageName}`}>
                      <strong>{component.productName}</strong>
                      <span>
                        {' '}— {component.packageName}
                        {component.quantity > 1 ? ` ×${component.quantity}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {item.description ? (
              <div className="ap-detail-block">
                <small>Mô tả gói</small>
                 <DescriptionText value={item.description}/>
              </div>
            ) : (
              components.length === 0 && (
                <p className="ao-detail-empty">Chưa có mô tả chi tiết cho gói sản phẩm này.</p>
              )
            )}
          </div>
        </div>

        <div className="ao-detail-footer">
          <div className="ao-detail-footer__left">
              <button type="button" className="ao-foot-btn ao-foot-btn--danger pressable" onClick={() => onDelete(item)}>
                <Trash2 size={14} /> Xóa gói sản phẩm
              </button>
          </div>
          <div className="ao-detail-footer__right">
              <button type="button" className="ao-foot-btn ao-foot-btn--ghost pressable" onClick={() => onToggle(item)}>
                {isActive ? <EyeOff size={14} /> : <Eye size={14} />} {isActive?'Ẩn gói':'Bật lại gói'}
              </button>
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
