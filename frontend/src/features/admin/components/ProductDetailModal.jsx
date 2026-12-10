import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { Eye, EyeOff, FileText, Pencil, Tag, Trash2, X } from 'lucide-react';
import { assetUrl } from "../../../services/api/client";
import { formatCurrency } from "../../catalog/productData";

import { useModalFocus } from './Shared';

export default function ProductDetailModal({ product, onClose, onEdit, onToggle, onDelete }) {
  const modalRef = useRef(null);
  useModalFocus(modalRef, onClose, false);

  const isActive = product.status === 'active';
  const salePrice = Number(product.price || product.basePrice || 0);
  const originalPrice = Number(product.originalPrice || 0);
  const features = Array.isArray(product.features) ? product.features.filter(Boolean) : [];
  const warranty = product.warrantyDescription || product.warranty || '';

  return createPortal(
    <div className="admin-modal-backdrop" onClick={onClose}>
      <section
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Chi tiết sản phẩm ${product.name}`}
        tabIndex={-1}
        className="admin-panel admin-crud-modal ao-detail-modal ap-detail-modal"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="admin-panel__head admin-modal-head ao-detail-modal__head">
          <div className="ap-detail-head">
            <img src={assetUrl(product.logo)} alt="" className="ap-detail-head__logo" />
            <div className="ap-detail-head__copy">
              <div className="ao-detail-modal__code-row">
                <h2>{product.name}</h2>
                <span className={`status-badge ${isActive ? 'status-badge--completed' : 'status-badge--cancelled'}`}>
                  {isActive ? 'Đang hiển thị' : 'Đã ẩn'}
                </span>
                {product.badge && <span className="ap-badge-pill">{product.badge === 'Hot' ? 'HOT' : product.badge}</span>}
              </div>
              <p className="ap-detail-head__sub">
                {product.soldCount || 0} lượt bán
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
              <h3>Thông số &amp; hiển thị</h3>
            </div>
            <dl className="ao-detail-meta">
              <div>
                <dt>Giá bán</dt>
                <dd className="ap-price-dd">{formatCurrency(salePrice)}</dd>
              </div>
              {originalPrice > salePrice && (
                <div>
                  <dt>Giá gốc</dt>
                  <dd className="ap-orig-dd">{formatCurrency(originalPrice)}</dd>
                </div>
              )}
              <div>
                <dt>Lượt bán</dt>
                <dd>{product.soldCount || 0}</dd>
              </div>
              <div>
                <dt>Nhãn sản phẩm</dt>
                <dd>{product.badge || 'Không có'}</dd>
              </div>
              <div>
                <dt>Nổi bật</dt>
                <dd>{product.isFeatured || product.featured ? 'Có' : 'Không'}</dd>
              </div>
              <div>
                <dt>Bán chạy</dt>
                <dd>{product.isBestSeller ? 'Có' : 'Không'}</dd>
              </div>
              {Array.isArray(product.packages) && (
                <div>
                  <dt>Số gói dịch vụ</dt>
                  <dd>{product.packages.length} gói</dd>
                </div>
              )}
            </dl>
          </div>

          <div className="ao-detail-card">
            <div className="ao-detail-card__head">
              <FileText size={15} />
              <h3>Nội dung sản phẩm</h3>
            </div>
            {product.shortDescription && (
              <div className="ap-detail-block">
                <small>Mô tả ngắn</small>
                <p>{product.shortDescription}</p>
              </div>
            )}
            {product.description && (
              <div className="ap-detail-block">
                <small>Mô tả chi tiết</small>
                <p>{product.description}</p>
              </div>
            )}
            {features.length > 0 && (
              <div className="ap-detail-block">
                <small>Tính năng nổi bật</small>
                <ul className="ao-detail-combo-list">
                  {features.map((feat, idx) => <li key={`${idx}-${feat}`}>{feat}</li>)}
                </ul>
              </div>
            )}
            {warranty && (
              <div className="ap-detail-block">
                <small>Bảo hành</small>
                <p>{warranty}</p>
              </div>
            )}
            {!product.shortDescription && !product.description && features.length === 0 && !warranty && (
              <p className="ao-detail-empty">Chưa cập nhật mô tả chi tiết cho sản phẩm này.</p>
            )}
          </div>
        </div>

        <div className="ao-detail-footer">
          <div className="ao-detail-footer__left">
            <button type="button" className="ao-foot-btn ao-foot-btn--danger pressable" onClick={() => onDelete(product)}>
              <Trash2 size={14} /> Xóa sản phẩm
            </button>
          </div>
          <div className="ao-detail-footer__right">
            <button type="button" className="ao-foot-btn ao-foot-btn--ghost pressable" onClick={() => onToggle(product)}>
              {isActive ? <EyeOff size={14} /> : <Eye size={14} />}
              {isActive ? 'Ẩn sản phẩm' : 'Hiện sản phẩm'}
            </button>
            <button type="button" className="ao-foot-btn ao-foot-btn--primary pressable" onClick={() => onEdit(product)}>
              <Pencil size={14} /> Chỉnh sửa
            </button>
          </div>
        </div>
      </section>
    </div>,
    document.body,
  );
}
