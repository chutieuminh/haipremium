import { assetUrl } from "../../../services/api/client";
import { formatCurrency } from "../../catalog/productData";

import { AdminDialog } from '../shared/Shared';

export default function ProductDetailModal({ product, busy = false, onClose, onEdit, onToggle, onDelete }) {
  const isActive = product.status === 'active';
  const salePrice = Number(product.price || product.basePrice || 0);
  const originalPrice = Number(product.originalPrice || 0);

  const headerContent = (
    <div className="ap-detail-head">
      {product.logo && <img src={assetUrl(product.logo)} alt="" className="ap-detail-head__logo" />}
      <div className="ap-detail-head__copy">
        <div className="ao-detail-modal__code-row">
          <h2>{product.name}</h2>
          <span className={`status-badge ${isActive ? 'status-badge--completed' : 'status-badge--cancelled'}`}>
            {isActive ? 'Hiển thị' : 'Đã ẩn'}
          </span>
          {product.badge && <span className="ap-badge-pill">{product.badge === 'Hot' ? 'HOT' : product.badge}</span>}
        </div>
        <p className="ap-detail-head__sub">
          {product.soldCount || 0} lượt bán
        </p>
      </div>
    </div>
  );

  const footer = (
    <>
      <div className="ao-detail-footer__left">
        <button type="button" className="ao-foot-btn ao-foot-btn--danger" disabled={busy} onClick={() => onDelete(product)}>
          Xóa sản phẩm
        </button>
      </div>
      <div className="ao-detail-footer__right">
        <button type="button" className="ao-foot-btn ao-foot-btn--ghost" disabled={busy} onClick={() => onToggle(product)}>
          {isActive ? 'Ẩn sản phẩm' : 'Hiện sản phẩm'}
        </button>
        <button type="button" className="ao-foot-btn ao-foot-btn--primary" disabled={busy} onClick={() => onEdit(product)}>
          Chỉnh sửa
        </button>
      </div>
    </>
  );

  return (
    <AdminDialog
      ariaLabel={`Chi tiết sản phẩm ${product.name}`}
      headerContent={headerContent}
      className="ap-detail-modal"
      onClose={onClose}
      busy={busy}
      footer={footer}
    >
      <div className="ao-detail-body">
        <div className="ao-detail-card">
          <div className="ao-detail-card__head">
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

      </div>
    </AdminDialog>
  );
}
