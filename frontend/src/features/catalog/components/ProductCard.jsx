import { useCatalog } from '../CatalogContext';
import { ShoppingCart } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { formatCurrency } from "../productData";
import { useStore } from "../../checkout/StoreContext";
import { assetUrl } from "../../../services/api/client";
import { createMicroTiltHandlers } from "../../../shared/utils/tactile3d";
import { getProductBadge } from '../productBadge';

const cardTilt = createMicroTiltHandlers(3);

export default function ProductCard({ product }) {
  const { settings }=useCatalog();
  const { addToCart, syncing } = useStore();
  const navigate = useNavigate();
  const originalPrice = Number(product.originalPrice || product.price || 0);
  const price = Number(product.price ?? product.basePrice ?? 0);
  const discount = originalPrice > price ? Math.round((1 - price / originalPrice) * 100) : 0;

  const badge = getProductBadge(product);

  return (
    <article
      className={`product-card product-card--${product.slug} tactile-3d is-resting`}
      onPointerMove={cardTilt.onPointerMove}
      onPointerLeave={cardTilt.onPointerLeave}
    >
      <div className="product-card__media">
        <Link to={`/products/${product.slug}`} className="product-card__logo-link">
          <img src={assetUrl(product.logo)||'/assets/brand-icon.svg'} alt={`Logo ${product.name}`} loading="lazy" />
        </Link>
        {badge && settings.product_badges_visible !== 'false' && <span className={`product-card__badge product-card__badge--${badge.type}`}>
          {badge.label}
        </span>}

      </div>
      <div className="product-card__body">
        <Link className="product-card__name" to={`/products/${product.slug}`}>{product.name}</Link>
        {settings.product_short_description_visible === 'true' && product.shortDescription?.trim() && <p className="product-card__short-description">{product.shortDescription}</p>}
        {settings.sales_visible!=='false'&&Number.isFinite(Number(product.soldCount))&&<small>{Number(product.soldCount)} lượt bán</small>}
        <div className="product-card__price">
          <div><strong>{product.packages?.length?formatCurrency(price):'Tạm ngừng bán'}</strong>{product.packages?.length>0&&originalPrice > price && <del>{formatCurrency(originalPrice)}</del>}</div>
          {product.packages?.length>0&&discount > 0 && <span>-{discount}%</span>}
        </div>
        <div className="product-card__actions">
          <Link className="button button--soft" to={`/products/${product.slug}`}>Chi tiết</Link>
          <button className="button button--primary icon-only" onClick={async () => { if (await addToCart(product)) navigate('/checkout'); }} aria-label="Chọn gói đặt hàng" disabled={syncing || !product.packages?.length || settings.orders_enabled==='false'}>
            <ShoppingCart size={18} />
          </button>
        </div>
      </div>
    </article>
  );
}
