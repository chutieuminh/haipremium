import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  Check,
  LifeBuoy,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Store,
} from 'lucide-react';
import { assetUrl } from "../../../services/api/client";
import { formatCurrency } from "../../catalog/productData";
import { createMicroTiltHandlers } from "../../../shared/utils/tactile3d";

const renewTilt = createMicroTiltHandlers(2.3);

export default function AccountRenew({
  services,
  catalogProducts,
  addToCart,
  syncing,
  zaloUrl,
  focusedKey,
  onSupportOrder,
  notify,
}) {
  const navigate = useNavigate();
  const [selectedPkgByKey, setSelectedPkgByKey] = useState({});
  const [renewingKey, setRenewingKey] = useState('');

  // Deduplicate by productId (keep the most urgent/recent service per product)
  const renewableServices = useMemo(() => {
    const seen = new Set();
    const list = [];
    services.forEach((svc) => {
      const id = String(svc.productId || svc.productName);
      if (seen.has(id)) return;
      seen.add(id);
      list.push(svc);
    });
    if (focusedKey) {
      list.sort((a, b) => (a.key === focusedKey ? -1 : b.key === focusedKey ? 1 : 0));
    }
    return list;
  }, [services, focusedKey]);

  const urgentCount = useMemo(
    () => renewableServices.filter((s) => s.state === 'expiring' || s.state === 'expired').length,
    [renewableServices],
  );

  // Catalog suggestions not yet owned
  const suggestedProducts = useMemo(() => {
    const ownedIds = new Set(renewableServices.map((s) => Number(s.productId)));
    return (catalogProducts || [])
      .filter((p) => !ownedIds.has(Number(p.id)) && (p.packages || []).some((pkg) => Number(pkg.stock || 0) > 0))
      .slice(0, 4);
  }, [catalogProducts, renewableServices]);

  const handleRenewNow = async (svc, prod, pkg) => {
    if (!prod || !pkg || syncing || renewingKey) return;
    if (Number(pkg.stock || 0) <= 0) {
      notify('Gói này tạm hết kho, bạn có thể nhắn Zalo để gia hạn thủ công.', 'info');
      return;
    }
    setRenewingKey(svc.key);
    try {
      const ok = await addToCart(prod, pkg, 1);
      if (ok) {
        notify(`Đã chọn gia hạn ${prod.name} (${pkg.label || pkg.name}).`);
        navigate('/checkout');
      }
    } finally {
      setRenewingKey('');
    }
  };

  return (
    <section className="acc-section hp-depth-enter">
      <div className="acc-section-head">
        <div>
          <h2><RefreshCw size={18} /> Gia hạn dịch vụ 1 chạm</h2>
          <p>Chọn thời hạn gia hạn mới cho các dịch vụ đang dùng — không gián đoạn dữ liệu và lịch sử làm việc.</p>
        </div>
        <a className="co-zalo-mini pressable" href={zaloUrl} target="_blank" rel="noreferrer">
          <img src="/assets/zalo_icon.svg" alt="Zalo" /> Gia hạn trực tiếp qua Zalo
        </a>
      </div>

      {urgentCount > 0 && (
        <div className="rnw-alert hp-receipt-enter" role="status">
          <AlertCircle size={18} />
          <div>
            <strong>Bạn có {urgentCount} dịch vụ sắp hết hạn hoặc đã hết hạn</strong>
            <span>Gia hạn sớm giúp giữ nguyên tài khoản chính chủ và không mất dữ liệu đang dùng.</span>
          </div>
        </div>
      )}

      {renewableServices.length ? (
        <div className="rnw-grid">
          {renewableServices.map((svc) => {
            const liveProduct = (catalogProducts || []).find((p) =>
              Number(p.id) === Number(svc.productId) || (svc.productSlug && p.slug === svc.productSlug),
            ) || svc.catalogProduct;
            const livePackages = liveProduct?.packages || [];
            const chosenPkgId = selectedPkgByKey[svc.key] ?? svc.packageId ?? livePackages[0]?.id;
            const chosenPkg = livePackages.find((p) => String(p.id) === String(chosenPkgId))
              || livePackages.find((p) => Number(p.stock || 0) > 0)
              || livePackages[0];
            const inStock = Number(chosenPkg?.stock || 0) > 0;
            const isFocused = focusedKey === svc.key;

            return (
              <article
                key={svc.key}
                className={`rnw-card tactile-3d is-resting ${isFocused ? 'is-focused' : ''}`}
                onPointerMove={renewTilt.onPointerMove}
                onPointerLeave={renewTilt.onPointerLeave}
              >
                <div className="rnw-card__head">
                  <div className="svc-card__brand">
                    <span className="shop-product__logo">
                      <img src={assetUrl(liveProduct?.logo || svc.logo)} alt="" loading="lazy" />
                    </span>
                    <div className="svc-card__title">
                      <h3>{svc.productName}</h3>
                      <span>Đang dùng: {svc.packageName}</span>
                    </div>
                  </div>
                  <span className={`svc-pill svc-pill--${svc.state}`}>
                    <i /> {svc.state === 'expired' ? 'Cần gia hạn ngay' : svc.stateLabel}
                  </span>
                </div>

                <div className="rnw-card__expiry">
                  <CalendarClock size={14} />
                  {svc.state === 'pending' ? (
                    <span>Đơn {svc.orderCode} đang chờ kích hoạt</span>
                  ) : svc.state === 'expired' ? (
                    <span>Hết hạn từ {svc.endDate.toLocaleDateString('vi-VN')} · Đơn cũ #{svc.orderCode}</span>
                  ) : (
                    <span>Hạn dự kiến: <strong>{svc.endDate.toLocaleDateString('vi-VN')}</strong> (còn {svc.daysLeft} ngày)</span>
                  )}
                </div>

                {/* Package Duration Tier Picker */}
                {livePackages.length > 0 ? (
                  <div className="rnw-tiers">
                    <small>Chọn gói gia hạn:</small>
                    <div className="rnw-tier-list">
                      {livePackages.map((pkg) => {
                        const active = String(chosenPkg?.id) === String(pkg.id);
                        const pkgOut = Number(pkg.stock || 0) <= 0;
                        return (
                          <button
                            key={pkg.id}
                            type="button"
                            className={`rnw-tier-btn pressable ${active ? 'is-active' : ''} ${pkgOut ? 'is-out' : ''}`}
                            onClick={() => setSelectedPkgByKey((prev) => ({ ...prev, [svc.key]: pkg.id }))}
                          >
                            <span className="rnw-tier-btn__name">
                              {active && <Check size={12} />} {pkg.label || pkg.name}
                            </span>
                            <b>{formatCurrency(pkg.price)}</b>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="rnw-fallback-note">Gói sản phẩm hiện không còn mở bán tự động. Nhấn hỗ trợ để shop báo giá gia hạn riêng.</p>
                )}

                <div className="rnw-card__foot">
                  <div className="rnw-price-box">
                    <small>{chosenPkg?.warrantyDays ? `Bảo hành ${chosenPkg.warrantyDays} ngày` : 'Gia hạn nhanh'}</small>
                    <strong>{chosenPkg ? formatCurrency(chosenPkg.price) : formatCurrency(svc.unitPrice)}</strong>
                  </div>

                  <div className="rnw-card__btns">
                    {liveProduct && chosenPkg && inStock ? (
                      <button
                        type="button"
                        className="button button--primary co-submit-btn pressable"
                        disabled={syncing || renewingKey === svc.key}
                        onClick={() => handleRenewNow(svc, liveProduct, chosenPkg)}
                      >
                        {renewingKey === svc.key ? (
                          <><span className="auth-spinner" aria-hidden="true" /> Đang tạo...</>
                        ) : (
                          <>Gia hạn ngay <ArrowRight size={15} /></>
                        )}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="button button--primary pressable"
                        onClick={() => onSupportOrder(svc.order)}
                      >
                        <LifeBuoy size={15} /> Yêu cầu gia hạn
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="acc-empty-card">
          <span className="support-empty__icon"><RefreshCw size={24} /></span>
          <strong>Chưa có dịch vụ nào cần gia hạn</strong>
          <p>Sau khi bạn mua dịch vụ tại Hải Premium, danh sách gia hạn 1 chạm với đầy đủ tuỳ chọn 1 tháng / 6 tháng / 1 năm sẽ tự động hiện tại đây.</p>
          <Link to="/" className="button button--primary pressable">
            <Store size={15} /> Chọn gói trên cửa hàng
          </Link>
        </div>
      )}

      {/* Discover More Packages Shelf */}
      {suggestedProducts.length > 0 && (
        <div className="rnw-suggest">
          <div className="rnw-suggest__head">
            <h3><Sparkles size={16} /> Có thể bạn muốn nâng cấp thêm</h3>
            <Link to="/">Xem toàn bộ cửa hàng →</Link>
          </div>
          <div className="rnw-suggest-grid">
            {suggestedProducts.map((prod) => {
              const firstPkg = prod.packages.find((p) => Number(p.stock || 0) > 0) || prod.packages[0];
              return (
                <article key={prod.id} className="rnw-suggest-card">
                  <div className="svc-card__brand">
                    <span className="shop-product__logo">
                      <img src={assetUrl(prod.logo)} alt="" loading="lazy" />
                    </span>
                    <div className="svc-card__title">
                      <strong>{prod.name}</strong>
                      <span>Từ {formatCurrency(firstPkg?.price ?? prod.price)}</span>
                    </div>
                  </div>
                  <div className="rnw-suggest-card__foot">
                    <small><ShieldCheck size={12} /> Bảo hành chính hãng</small>
                    <button
                      type="button"
                      className="rnw-mini-cta pressable"
                      disabled={syncing}
                      onClick={async () => {
                        if (firstPkg && await addToCart(prod, firstPkg, 1)) {
                          navigate('/checkout');
                        }
                      }}
                    >
                      Đặt ngay →
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
