import { Monitor, Smartphone, X, Headset, Search, PackageCheck } from 'lucide-react';
import { assetUrl } from '../../../services/api/client';
import { formatCurrency } from '../../catalog/productData';
import { getProductBadge } from '../../catalog/productBadge';
import './storefront-preview.css';

export function StorefrontPreview({ settings = {}, products = [], mode, onModeChange, onClose }) {
  const featured = products.find((product) => product.slug === settings.default_product) || products[0];
  const visibleProducts = featured
    ? [featured, ...products.filter((product) => product.slug !== featured.slug)].slice(0, 4)
    : products.slice(0, 4);
  const logo = assetUrl(settings.site_logo) || '/assets/brand-icon.svg';

  return (
    <div className="as-store-preview-backdrop">
      <section
        className="as-store-preview"
        role="dialog"
        aria-modal="true"
        aria-label="Xem trước giao diện cửa hàng"
        tabIndex={-1}
        autoFocus
        onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }}
      >
        <header className="as-store-preview__toolbar">
          <div>
            <strong>Xem trước giao diện cửa hàng</strong>
            <span>Đang xem các thay đổi chưa lưu</span>
          </div>
          <div className="as-store-preview__actions">
            <div className="as-store-preview__modes" role="group" aria-label="Kích thước xem trước">
              <button type="button" className={mode === 'desktop' ? 'is-active' : ''} aria-pressed={mode === 'desktop'} onClick={() => onModeChange('desktop')}>
                <Monitor size={15} /> Desktop
              </button>
              <button type="button" className={mode === 'mobile' ? 'is-active' : ''} aria-pressed={mode === 'mobile'} onClick={() => onModeChange('mobile')}>
                <Smartphone size={15} /> Điện thoại
              </button>
            </div>
            <button type="button" className="as-store-preview__close" aria-label="Đóng xem trước" onClick={onClose}><X size={18} /></button>
          </div>
        </header>

        <div className={`as-store-preview__stage as-store-preview__stage--${mode}`}>
          <div className={`as-store-mock as-store-mock--${mode}`}>
            <header className="as-store-mock__header">
              <div className="as-store-mock__brand">
                <img src={logo} alt="" onError={(event) => { event.currentTarget.src = '/assets/brand-icon.svg'; }} />
                <span><strong>{settings.site_name || 'Hải Premium'}</strong><small>{settings.slogan || 'Premium Apps'}</small></span>
              </div>
              <div className="as-store-mock__account"><span>Đăng ký</span><b>Đăng nhập</b></div>
            </header>
            <main className="as-store-mock__content">
              <div className="as-store-mock__section-head">
                <strong>Chọn sản phẩm</strong>
                <div><Search size={14} /><span>Tìm sản phẩm...</span></div>
              </div>
              <div className="as-store-mock__products">
                {visibleProducts.length ? visibleProducts.map((product) => {
                  const badge = settings.product_badges_visible !== 'false' ? getProductBadge(product) : null;
                  return (
                    <article className={`as-store-mock__product ${product.slug === featured?.slug ? 'is-featured' : ''}`} key={product.id || product.slug}>
                      <img src={assetUrl(product.logo) || '/assets/brand-icon.svg'} alt="" onError={(event) => { event.currentTarget.src = '/assets/brand-icon.svg'; }} />
                      <strong>{product.name}</strong>
                      {badge && <small className={`as-store-mock__badge as-store-mock__badge--${badge.type}`}>{badge.label}</small>}
                      {settings.product_short_description_visible === 'true' && product.shortDescription?.trim() && <small>{product.shortDescription}</small>}
                      {settings.sales_visible !== 'false' && Number.isFinite(Number(product.soldCount)) && <small>{Number(product.soldCount)} lượt bán</small>}
                      <b>Từ {formatCurrency(Number(product.price || 0))}</b>
                    </article>
                  );
                }) : (
                  <div className="as-store-mock__no-products">Chưa có sản phẩm để xem trước</div>
                )}
              </div>

              {featured && (
                <div className="as-store-mock__lower">
                  <section className="as-store-mock__packages">
                    <div><PackageCheck size={16} /><strong>Gói sản phẩm</strong><span>{featured.name}</span></div>
                    {(featured.packages || []).slice(0, 2).map((item) => (
                      <article key={item.id}>
                        <span>{item.name || item.label || item.duration || 'Gói dịch vụ'}</span>
                        <strong>{formatCurrency(Number(item.price || 0))}</strong>
                      </article>
                    ))}
                    {!featured.packages?.length && <small>Chưa có gói khả dụng</small>}
                  </section>
                  <aside className="as-store-mock__order">
                    <strong>Tổng đơn hàng</strong>
                    <span>Chọn một gói sản phẩm</span>
                    <b>0 ₫</b>
                    <i>Gửi yêu cầu đặt hàng</i>
                  </aside>
                </div>
              )}
            </main>
            {settings.contact_widget_enabled !== 'false' && <div className="as-store-mock__support" title="Nút hỗ trợ nổi"><Headset size={18} /></div>}
          </div>
        </div>
      </section>
    </div>
  );
}
