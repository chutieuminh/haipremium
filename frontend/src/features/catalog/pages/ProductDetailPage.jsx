import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BadgeCheck, ChevronRight, Minus, Plus, RefreshCcw, ShieldCheck, Zap } from "lucide-react";
import ProductCard from '../components/ProductCard';
import SectionHeading from "../../../shared/components/SectionHeading";
import { formatCurrency } from "../productData";
import { warrantyLabel, sharedUsersLabel } from '../packageDisplay';
import DescriptionText from '../DescriptionText';
import { useStore } from "../../checkout/StoreContext";
import { useCatalog } from "../CatalogContext";
import { api, assetUrl } from "../../../services/api/client";
import { createMicroTiltHandlers } from "../../../shared/utils/tactile3d";

const detailMediaTilt = createMicroTiltHandlers(2.8);
const optionTilt = createMicroTiltHandlers(2.5);


const tabs = ['Mô tả gói', 'Hướng dẫn sử dụng', 'Bảo hành'];

export default function ProductDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { addToCart, syncing } = useStore();
  const { products } = useCatalog();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedPackageId, setSelectedPackageId] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [activeTab, setActiveTab] = useState('Mô tả gói');

  useEffect(() => {
    let active = true;
    setQuantity(1);
    setProduct(null);
    setLoading(true);
    setError('');
    api.get(`/products/${slug}`)
      .then((payload) => {
        if (!active) return;
        setProduct(payload.data);
        setSelectedPackageId(payload.data.packages?.[0]?.id ?? null);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [slug]);

  const selectedPackage = product?.packages?.find((item) => String(item.id) === String(selectedPackageId)) || product?.packages?.[0];
  const related = useMemo(() => products.filter((item) => item.id !== product?.id).slice(0, 4), [products, product?.id]);

  if (loading) return <div className="page section"><div className="container loading-panel">Đang tải chi tiết sản phẩm...</div></div>;
  if (!product || error) {
    return (
      <div className="page section"><div className="container empty-state"><h1>Không tìm thấy sản phẩm</h1><p>{error || 'Sản phẩm có thể đã thay đổi hoặc không còn hiển thị.'}</p><Link to="/products" className="button button--primary">Quay lại danh sách</Link></div></div>
    );
  }

  const tabContent = {
    'Hướng dẫn sử dụng': <p>{product.usageInstructions || 'Cửa hàng sẽ liên hệ và cung cấp hướng dẫn kích hoạt sau khi xác nhận đơn hàng.'}</p>,
    'Bảo hành': <p>{product.warrantyDescription || product.warranty}</p>,
    ...(product.terms?{'Điều khoản sử dụng':<p>{product.terms}</p>}:{}),

  };

  return (
    <div className="page product-detail-page">
      <div className="container breadcrumb"><Link to="/">Trang chủ</Link><ChevronRight size={14} /><Link to="/products">Sản phẩm</Link><ChevronRight size={14} /><span>{product.name}</span></div>
      <section className="container product-detail-grid">
        <div
          className="product-detail-media tactile-3d is-resting"
          onPointerMove={detailMediaTilt.onPointerMove}
          onPointerLeave={detailMediaTilt.onPointerLeave}
        >
          <button className="back-floating" onClick={() => navigate(-1)}><ArrowLeft size={17} /> Quay lại</button>
          <div className={`product-detail-logo product-detail-logo--${product.slug}`}><img src={assetUrl(product.logo)} alt={product.name} /></div>
          <div className="product-detail-trust"><span><BadgeCheck /> Kích hoạt trên tài khoản bạn quản lý</span><span><RefreshCcw />Chính sách hỗ trợ rõ ràng</span><span><Zap />Hướng dẫn kích hoạt chi tiết</span></div>
        </div>

        <div className="product-detail-info">
          <span className="eyebrow">Tài khoản premium</span>
          <div className="product-title-row"><h1>{product.name}</h1></div>

          <div className="package-picker">
            <div className="package-picker__head"><h3>Chọn gói sử dụng</h3></div>
            <div className="package-options">
              {(product.packages || []).map((item) => (
                  <button
                    key={item.id}
                    className={`tactile-3d is-resting ${String(selectedPackage?.id) === String(item.id) ? 'active' : ''}`}
                    onPointerMove={optionTilt.onPointerMove}
                    onPointerLeave={optionTilt.onPointerLeave}
                    onClick={() => { setSelectedPackageId(item.id); setQuantity(1); }}
                  >
                  <strong>{item.name || item.label}</strong><span>{item.duration} · {sharedUsersLabel(item)||item.accountType} · {warrantyLabel(item)}</span><b>{formatCurrency(item.price ?? item.salePrice)}</b>
                  {item.components?.length > 0 && <small>Gồm: {item.components.map(component => `${component.productName} — ${component.packageName}${component.quantity > 1 ? ` × ${component.quantity}` : ''}`).join('; ')}</small>}
                </button>
              ))}
            </div>
          </div>

          <div className="product-buy-box">
            <div className="detail-price"><small>Giá gói đã chọn</small><strong>{formatCurrency(selectedPackage?.price ?? selectedPackage?.salePrice ?? product.price)}</strong>{selectedPackage?.originalPrice > (selectedPackage?.price ?? selectedPackage?.salePrice) && <del>{formatCurrency(selectedPackage.originalPrice)}</del>}</div>
            <div className="quantity-control"><button aria-label="Giảm số lượng" disabled={quantity <= 1 || syncing} onClick={() => setQuantity(Math.max(1, quantity - 1))}><Minus size={16} /></button><span>{quantity}</span><button aria-label="Tăng số lượng" disabled={syncing || quantity >= 99} onClick={() => setQuantity(Math.min(99, quantity + 1))}><Plus size={16} /></button></div>
            <button className="button button--primary button--large" disabled={syncing || !selectedPackage} onClick={async () => { if (await addToCart(product, selectedPackage, quantity)) navigate('/checkout'); }}>Đặt hàng</button>
          </div>
          <div className="detail-notes"><span><ShieldCheck size={18} /> Dữ liệu bàn giao chỉ hiển thị cho chủ đơn hàng</span><span><BadgeCheck size={18} /> Hỗ trợ trong thời gian gói còn hiệu lực</span></div>
        </div>
      </section>

      <section className="section section--muted product-tabs-section">
        <div className="container">
          <div className="product-tabs">{[...tabs,...(product.terms?['Điều khoản sử dụng']:[])].map((tab) => <button key={tab} className={activeTab === tab ? 'active' : ''} onClick={() => setActiveTab(tab)}>{tab}</button>)}</div>
            <div key={activeTab} className="product-tab-content hp-depth-enter"><h2>{activeTab}</h2>{activeTab==='Mô tả gói'&&(selectedPackage?.description?<DescriptionText value={selectedPackage.description}/>:<p>Chưa có mô tả gói.</p>)} {tabContent[activeTab]}</div>
        </div>
      </section>

      {related.length > 0 && <section className="section"><div className="container"><SectionHeading eyebrow="Có thể bạn quan tâm" title="Sản phẩm liên quan" to="/products" /><div className="product-grid">{related.map((item) => <ProductCard key={item.id} product={item} />)}</div></div></section>}
    </div>
  );
}
