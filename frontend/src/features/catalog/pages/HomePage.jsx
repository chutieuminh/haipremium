import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Box, Check, ChevronDown, ChevronUp, Clock3, Info, Minus, Plus, Search, ShieldCheck, ShoppingCart, X, Zap,
} from 'lucide-react';
import { useCatalog } from "../CatalogContext";
import { useStore } from "../../checkout/StoreContext";
import { useAuth } from "../../auth/AuthContext";
import { formatCurrency } from "../productData";
import { api, assetUrl } from "../../../services/api/client";
import { createMicroTiltHandlers, useRollingNumber } from "../../../shared/utils/tactile3d";

const money = (value) => formatCurrency(Number(value || 0));
const productTilt = createMicroTiltHandlers(2.8);
const packageTilt = createMicroTiltHandlers(3.2);

export default function HomePage() {
  const { products, loading, error, reload, totalProducts } = useCatalog();
  const { cart, addToCart, updateQuantity, removeFromCart, cartTotal, cartCount, syncing } = useStore();
  const { user, openAuthModal } = useAuth();

  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [selectedFromSearch,setSelectedFromSearch] = useState(null);
  const [searchResults,setSearchResults] = useState(null);
  const [detailExpanded, setDetailExpanded] = useState(false);
  const [detailBySlug, setDetailBySlug] = useState({});
  useEffect(()=>{ let active=true; if(!query.trim()){setSearchResults(null);return;} const timer=setTimeout(()=>{api.get('/products?limit=100&q='+encodeURIComponent(query.trim())).then(p=>{if(active)setSearchResults(p.data)}).catch(()=>{if(active)setSearchResults(null)})},200);return()=>{active=false;clearTimeout(timer)};},[query]);
  const rollingTotal = useRollingNumber(cartTotal, 220);

  const visibleProducts = useMemo(() => (searchResults ?? products).filter((item) =>
    item.name.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi')),
  ), [products, query, searchResults]);
  const selectedProduct = products.find((item) => Number(item.id) === Number(selectedId ?? cart[0]?.productId))
    || (selectedFromSearch?.id === selectedId ? selectedFromSearch : null)
    || products.find((item) => item.slug === 'chatgpt-plus')
    || products[0];

  useEffect(() => {
    const slug = selectedProduct?.slug;
    setDetailExpanded(false);
    if (!slug || detailBySlug[slug]) return undefined;
    let active = true;
    api.get('/products/' + encodeURIComponent(slug))
      .then((payload) => {
        if (active && payload?.data) {
          setDetailBySlug((prev) => ({ ...prev, [slug]: payload.data }));
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, [selectedProduct?.slug]);

  const activeDetail = (selectedProduct?.slug && detailBySlug[selectedProduct.slug]) || selectedProduct;

  const isPackageInCart = (productId, pkgId) => cart.some((item) =>
    Number(item.productId) === Number(productId) && String(item.packageId) === String(pkgId),
  );

  const addPackage = (product, pkg) => {
    if (!product || !pkg) return;
    if (syncing) return;
    if (!isPackageInCart(product.id, pkg.id)) addToCart(product, pkg, 1);
  };
  const chooseProduct = (product) => {
    setSelectedId(product.id); setSelectedFromSearch(product);
    addPackage(product, product.packages?.[0]);
  };

  return (
    <>
      <section className="shop-catalog">
        <div className="shop-section-head">
          <h1><Box />Chọn sản phẩm</h1>
          <label className="shop-search"><Search /><input aria-label="Tìm sản phẩm" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm sản phẩm..." /></label>
        </div>
        {error && <div className="shop-note">Không thể tải sản phẩm. <button type="button" onClick={reload}>Thử lại</button></div>}
        {loading ? <div className="shop-loading">Đang tải sản phẩm…</div> : <div className="shop-product-grid">
          {visibleProducts.map((product) => {
            const selected = Number(selectedProduct?.id) === Number(product.id);
            return <button key={product.id} disabled={syncing} onClick={() => chooseProduct(product)} onPointerMove={productTilt.onPointerMove} onPointerLeave={productTilt.onPointerLeave} className={`shop-product tactile-3d is-resting ${selected ? 'is-selected' : ''}`}>
              <span className={`shop-product__logo shop-product__logo--${product.slug}`}><img src={assetUrl(product.logo)} alt="" loading="lazy" /></span>
              <span className="shop-product__copy"><strong>{product.name}</strong><small>Từ {money(product.price)}</small></span>
            </button>;
          })}
          {!visibleProducts.length && <p className="shop-empty">Không tìm thấy sản phẩm phù hợp.</p>}
        </div>}

        <div className="shop-package-heading"><h2><Zap />Gói sản phẩm</h2>{selectedProduct && <span>{selectedProduct.name}</span>}</div>
        <div className="shop-package-grid">
          {(selectedProduct?.packages || []).map((pkg, index) => {
            const inCart = isPackageInCart(selectedProduct.id, pkg.id);
            return <article key={pkg.id} className={`shop-package tactile-3d is-resting hp-depth-enter ${inCart ? 'is-selected' : ''}`} style={{ animationDelay: `${index * 35}ms` }} role="button" aria-disabled={syncing} aria-pressed={inCart} tabIndex={syncing ? -1 : 0} onPointerMove={packageTilt.onPointerMove} onPointerLeave={packageTilt.onPointerLeave} onClick={() => addPackage(selectedProduct, pkg)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); addPackage(selectedProduct, pkg); } }}>
              <div className="shop-package__top"><div className="shop-package__badge">{pkg.label || pkg.name}</div></div>
              <ul><li><Clock3 />{pkg.duration || 'Gói dịch vụ'}</li><li><ShieldCheck />{pkg.warrantyDays ? `Bảo hành ${pkg.warrantyDays} ngày` : 'Không bảo hành'}</li></ul>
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
                  <img src={assetUrl(item.logo)} alt="" />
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
          <strong>{money(rollingTotal)}</strong>
        </div>
        <Link
          className={`shop-checkout ${(!cart.length || syncing) ? 'is-disabled' : ''}`}
          to={cart.length && !syncing ? '/checkout' : '/'}
          onClick={(event) => {
            if (!cart.length || syncing) {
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
            {activeDetail.shortDescription && <p>{activeDetail.shortDescription}</p>}
            {activeDetail.description && activeDetail.description !== activeDetail.shortDescription && <p>{activeDetail.description}</p>}
            {Array.isArray(activeDetail.features) && activeDetail.features.length > 0 && (
              <ul>
                {activeDetail.features.map((feat) => <li key={feat}>{feat}</li>)}
              </ul>
            )}
            {activeDetail.usageInstructions && (
              <div className="shop-detail-card__note">
                <strong>Hướng dẫn sử dụng:</strong> {activeDetail.usageInstructions}
              </div>
            )}
            {(activeDetail.warrantyDescription || activeDetail.warranty) && (
              <div className="shop-detail-card__note">
                <strong>Bảo hành:</strong> {activeDetail.warrantyDescription || activeDetail.warranty}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
