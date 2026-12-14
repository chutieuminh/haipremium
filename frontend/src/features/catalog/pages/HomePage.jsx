import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Box, Check, ChevronDown, ChevronUp, Clock3, Info, Minus, Plus, Search, ShieldCheck, ShoppingCart, X, Zap,
} from 'lucide-react';
import { useCatalog } from "../CatalogContext";
import { useStore } from "../../checkout/StoreContext";
import { useAuth } from "../../auth/AuthContext";
import { formatCurrency } from "../productData";
import { warrantyLabel, sharedUsersLabel } from '../packageDisplay';
import DescriptionText from '../DescriptionText';
import { api, assetUrl } from "../../../services/api/client";
import { createMicroTiltHandlers, useRollingNumber } from "../../../shared/utils/tactile3d";
import { getProductBadge } from '../productBadge';

const money = (value) => formatCurrency(Number(value || 0));
const productTilt = createMicroTiltHandlers(2.8);
const packageTilt = createMicroTiltHandlers(3.2);
function RollingTotal({ value }) { return <strong>{money(useRollingNumber(value, 220))}</strong>; }

export default function HomePage() {
  const { products, loading, error, reload, settings } = useCatalog();
  const { cart, addToCart, updateQuantity, removeFromCart, cartTotal, cartCount, syncing } = useStore();
  const { user, openAuthModal } = useAuth();

  const [query, setQuery] = useState('');
  const [selectedFromSearch, setSelectedFromSearch] = useState(null);
  const [searchResults, setSearchResults] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [detailExpanded, setDetailExpanded] = useState(false);

  useEffect(() => {
    const keyword = query.trim();
    if (!keyword) {
      setSearchResults(null);
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api.get(`/products?limit=100&q=${encodeURIComponent(keyword)}`, { signal: controller.signal })
        .then((payload) => setSearchResults(payload.data || []))
        .catch(() => { if (!controller.signal.aborted) setSearchResults(null); });
    }, 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);

  const visibleProducts = searchResults ?? products.filter((item) =>
    item.name.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi')),
  );

  const selectedProduct = products.find((item) => Number(item.id) === Number(selectedId ?? cart[0]?.productId))
    || (selectedFromSearch?.id === selectedId ? selectedFromSearch : null)
    || products.find((item) => item.slug === (settings.default_product??'chatgpt-plus'))
    || products[0];

  useEffect(() => {
    setDetailExpanded(false);
  }, [selectedProduct?.slug]);

  const activeDetail = selectedProduct;
  const detailPackage = selectedProduct?.packages?.find(pkg => String(pkg.id) === String(cart[0]?.packageId)) || selectedProduct?.packages?.[0];

  const isPackageInCart = (productId, pkgId) => cart.some((item) =>
    Number(item.productId) === Number(productId) && String(item.packageId) === String(pkgId),
  );

  const addPackage = (product, pkg) => {
    if (!product || !pkg) return;
    if (syncing) return;
    if (!isPackageInCart(product.id, pkg.id)) addToCart(product, pkg, 1);
  };
  const chooseProduct = (product) => {
    setSelectedId(product.id);
    setSelectedFromSearch(product);
    addPackage(product, product.packages?.[0]);
  };

  return (
    <>
      <section className="shop-catalog">
        <div className="shop-section-head">
          <h1><Box />Chọn sản phẩm</h1>
          <label className="shop-search"><Search aria-hidden="true" /><input aria-label="Tìm sản phẩm" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm sản phẩm..." />{query && <button type="button" onClick={() => setQuery('')} aria-label="Xóa tìm kiếm"><X size={16} /></button>}</label>
        </div>
        {error && <div className="shop-note" role="alert"><span>Không thể tải sản phẩm.</span><button type="button" onClick={() => reload()}>Thử lại</button></div>}
        {loading ? <div className="shop-loading">Đang tải sản phẩm…</div> : <div className="shop-product-grid">
          {visibleProducts.map((product) => {
            const selected = Number(selectedProduct?.id) === Number(product.id);
            const badge = settings.product_badges_visible !== 'false' ? getProductBadge(product) : null;
            return <button key={product.id} type="button" onClick={() => chooseProduct(product)} onPointerMove={productTilt.onPointerMove} onPointerLeave={productTilt.onPointerLeave} className={`shop-product tactile-3d is-resting ${selected ? 'is-selected' : ''}`}>
              <span className={`shop-product__logo shop-product__logo--${product.slug}`}><img src={assetUrl(product.logo)||'/assets/brand-icon.svg'} alt="" loading="lazy" /></span>
              <span className="shop-product__copy"><strong>{product.name}</strong>{badge&&<span className={`shop-product__badge shop-product__badge--${badge.type}`}>{badge.label}</span>}{settings.product_short_description_visible==='true'&&product.shortDescription?.trim()&&<small className="shop-product__description">{product.shortDescription}</small>}{settings.sales_visible!=='false'&&Number.isFinite(Number(product.soldCount))&&<small>{Number(product.soldCount)} lượt bán</small>}<small>{product.packages?.length?`Từ ${money(product.price)}`:'Chưa có gói'}</small></span>
            </button>;
          })}
          {!visibleProducts.length && <p className="shop-empty">Không tìm thấy sản phẩm phù hợp.</p>}
        </div>}

        <div className="shop-package-heading"><h2><Zap />Gói sản phẩm</h2>{selectedProduct && <span>{selectedProduct.name}</span>}</div>
        <div className="shop-package-grid">
          {(selectedProduct?.packages || []).map((pkg, index) => {
            const inCart = isPackageInCart(selectedProduct.id, pkg.id);
            return <article key={pkg.id} className={`shop-package tactile-3d is-resting hp-depth-enter ${inCart ? 'is-selected' : ''}`} style={{ animationDelay: `${index * 35}ms` }} role="button" aria-disabled={syncing} aria-pressed={inCart} tabIndex={syncing ? -1 : 0} onPointerMove={packageTilt.onPointerMove} onPointerLeave={packageTilt.onPointerLeave} onClick={() => addPackage(selectedProduct, pkg)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); addPackage(selectedProduct, pkg); } }}>
              <div className="shop-package__top"><div className="shop-package__badge">{pkg.name || pkg.label}</div></div>
              <ul><li><Clock3 />{pkg.duration || 'Gói dịch vụ'}</li><li><ShieldCheck />{warrantyLabel(pkg)}</li><li><Info />{sharedUsersLabel(pkg)||pkg.accountType}</li></ul>
              {pkg.components?.length>0&&<p className="shop-package__description">Gồm: {pkg.components.map(c=>`${c.productName} – ${c.packageName}${c.quantity>1?` × ${c.quantity}`:''}`).join('; ')}</p>}
              <div className="shop-package__foot"><strong className="shop-package__price">{money(pkg.price)}</strong></div>
            </article>;
          })}
          {!selectedProduct?.packages?.length && <div className="shop-empty">Sản phẩm này hiện chưa có gói khả dụng.</div>}
        </div>

      </section>

      <aside className="shop-order-card">
        <div className="shop-order-card__head">
          <h2><span><ShoppingCart /></span>Tổng đơn hàng</h2>
          <small>{cartCount} sản phẩm</small>
        </div>
        {cart.length ? (
          <div className="shop-cart-list">
            {cart.map((item) => (
              <article className="shop-cart-item hp-receipt-enter" key={item.key || item.id}>
                <span className={`shop-cart-item__logo shop-cart-item__logo--${item.slug || 'default'}`}>
                  <img src={assetUrl(item.logo) || '/assets/brand-icon.svg'} alt="" />
                </span>
                <div className="shop-cart-item__info">
                  <strong>{item.name}</strong>
                  <small>{item.packageLabel || item.packageName || item.accountType}</small>
                  <b>{money(item.price)}</b>
                </div>
                <button
                  className="shop-cart-item__remove"
                  disabled={syncing}
                  onClick={() => removeFromCart(item.key || item.id)}
                  aria-label="Xóa sản phẩm"
                >
                  <X size={15} />
                </button>
                <div className="shop-quantity">
                  <button
                    disabled={syncing || item.quantity <= 1}
                    onClick={() => updateQuantity(item.key || item.id, item.quantity - 1)}
                    aria-label="Giảm số lượng"
                  >
                    <Minus />
                  </button>
                  <span>{item.quantity}</span>
                  <button
                    disabled={syncing || item.quantity >= 99}
                    onClick={() => updateQuantity(item.key || item.id, item.quantity + 1)}
                    aria-label="Tăng số lượng"
                  >
                    <Plus />
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="shop-cart-empty">
            <ShoppingCart />
            <span>Chưa chọn gói sản phẩm</span>
            <small>Chọn một gói để bắt đầu đặt hàng.</small>
          </div>
        )}
        <div className="shop-order-total">
          <span>Giá trị đơn hàng</span>
          <RollingTotal value={cartTotal} />
        </div>
        <Link
          className={`shop-checkout ${(!cart.length || syncing || settings.orders_enabled === 'false') ? 'is-disabled' : ''}`}
          aria-disabled={!cart.length || syncing || settings.orders_enabled === 'false'}
          to={cart.length && !syncing && settings.orders_enabled !== 'false' ? '/checkout' : '/'}
          onClick={(event) => {
            if (!cart.length || syncing || settings.orders_enabled==='false') {
              event.preventDefault();
              return;
            }
            if (!user) {
              event.preventDefault();
              openAuthModal({ tab: 'login', redirectTo: '/checkout' });
            }
          }}
        >
          <Check />Gửi yêu cầu đặt hàng
        </Link>
        {settings.orders_enabled==='false'&&<p className="shop-note">Cửa hàng đang tạm dừng nhận đơn mới.</p>}
        {settings.order_instructions&&<p className="hp-config-text">{settings.order_instructions}</p>}
        <p className="shop-secure-note"><ShieldCheck />Cửa hàng sẽ liên hệ để xác nhận</p>
      </aside>

      {activeDetail && (
        <div className="shop-detail-section">
          <div className="shop-detail-head">
            <h2><Info />Thông tin chi tiết</h2>
            <button
              type="button"
              className="shop-detail-toggle"
              onClick={() => setDetailExpanded((prev) => !prev)}
              aria-expanded={detailExpanded}
            >
              {detailExpanded ? <>Thu gọn <ChevronUp size={15} /></> : <>Xem thêm <ChevronDown size={15} /></>}
            </button>
          </div>
          <div className={`shop-detail-card ${detailExpanded ? 'is-expanded' : ''}`}>
            <h3>{activeDetail.name}</h3>
            {activeDetail.shortDescription?.trim() && <p className="shop-detail-card__lead">{activeDetail.shortDescription}</p>}
            {detailPackage?.description?.trim() && <div className="shop-detail-card__note"><strong>{detailPackage.name || detailPackage.label}:</strong><DescriptionText value={detailPackage.description}/></div>}
            {activeDetail.description?.trim() && <div className="shop-detail-card__note"><strong>Mô tả sản phẩm:</strong><DescriptionText value={activeDetail.description}/></div>}
            {activeDetail.features?.length > 0 && (
              <ul className="shop-detail-card__features">
                {activeDetail.features.map((feat, idx) => <li key={idx}><Check size={14} /> <span>{feat}</span></li>)}
              </ul>
            )}
          </div>
        </div>
      )}
    </>
  );
}
