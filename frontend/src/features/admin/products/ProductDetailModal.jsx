import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { Eye, EyeOff, FileText, Pencil, Tag, Trash2, X } from 'lucide-react';
import { assetUrl } from "../../../services/api/client";
import { formatCurrency } from "../../catalog/productData";

import { useModalFocus } from '../shared/Shared';

export default function ProductDetailModal({ product, busy = false, onClose, onEdit, onToggle, onDelete }) {
  const modalRef = useRef(null);
  useModalFocus(modalRef, onClose, false);

  const isActive = product.status === 'active';
  const salePrice = Number(product.price || product.basePrice || 0);
  const originalPrice = Number(product.originalPrice || 0);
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
            {product.logo && <img src={assetUrl(product.logo)} alt="" className="ap-detail-head__logo" />}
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
              {product.category?.name && (
                <div>
                  <dt>Danh mục</dt>
                  <dd>{product.category.name}</dd>
                </div>
              )}
              <div>
                <dt>Thứ tự hiển thị</dt>
                <dd>{product.sortOrder ?? 0}</dd>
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
              <h3>Chính sách &amp; hướng dẫn</h3>
            </div>
            {warranty && (
              <div className="ap-detail-block">
                <small>Bảo hành</small>
                <p>{warranty}</p>
              </div>
            )}
            {product.usageInstructions && (
              <div className="ap-detail-block">
                <small>Hướng dẫn sử dụng</small>
                <p>{product.usageInstructions}</p>
              </div>
            )}
            {product.terms && (
              <div className="ap-detail-block">
                <small>Điều khoản sử dụng</small>
                <p>{product.terms}</p>
              </div>
            )}
            {!warranty && !product.usageInstructions && !product.terms && (
              <p className="ao-detail-empty">Chưa cập nhật chính sách bảo hành và hướng dẫn.</p>
            )}
          </div>
        </div>

        <div className="ao-detail-footer">
          <div className="ao-detail-footer__left">
            <button type="button" className="ao-foot-btn ao-foot-btn--danger pressable" disabled={busy} onClick={() => onDelete(product)}>
              <Trash2 size={14} /> Xóa sản phẩm
            </button>
          </div>
          <div className="ao-detail-footer__right">
            <button type="button" className="ao-foot-btn ao-foot-btn--ghost pressable" disabled={busy} onClick={() => onToggle(product)}>
              {isActive ? <EyeOff size={14} /> : <Eye size={14} />}
              {isActive ? 'Ẩn sản phẩm' : 'Hiện sản phẩm'}
            </button>
            <button type="button" className="ao-foot-btn ao-foot-btn--primary pressable" disabled={busy} onClick={() => onEdit(product)}>
              <Pencil size={14} /> Chỉnh sửa
            </button>
          </div>
        </div>
      </section>
    </div>,
    document.body,
  );
}
