import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CalendarCheck2,
  CalendarClock,
  Check,
  ChevronRight,
  Clock3,
  Layers,
  RefreshCw,
  Search,
  Store,
  X,
} from 'lucide-react';
import { assetUrl } from "../../../services/api/client";
import { warrantyLabel } from '../../catalog/packageDisplay';
import { formatCurrency } from "../../catalog/productData";
import { createMicroTiltHandlers } from "../../../shared/utils/tactile3d";
import { addServiceDuration, parseDuration, formatServiceDate, remainingTimeLabel } from '../serviceRecords';

const renewTilt = createMicroTiltHandlers(2.1);
const pendingStatuses = new Set(['pending', 'pending_payment', 'payment_review', 'paid', 'processing']);
const renewalStatuses = {
  pending: 'Chờ xác nhận',
  pending_payment: 'Chờ xác nhận',
  payment_review: 'Đang xử lý',
  paid: 'Đang xử lý',
  processing: 'Đang xử lý',
  completed: 'Đã gia hạn',
  cancelled: 'Đã hủy',
  refunded: 'Đã hoàn tiền',
};
const isAvailable = (pkg) => pkg.isActive !== false;

function getRenewalStatusTone(status) {
  if (status === 'completed') return 'active';
  if (status === 'cancelled' || status === 'refunded') return 'expired';
  if (status === 'pending' || status === 'pending_payment') return 'expiring';
  return 'pending';
}

export default function RenewalPanel({
  services = [],
  orders = [],
  catalogProducts = [],
  addToCart,
  syncing,
  zaloUrl,
  focusedKey,
  notify,
}) {
  const navigate = useNavigate();
  const [selectedPkgByKey, setSelectedPkgByKey] = useState({});
  const [renewingKey, setRenewingKey] = useState('');
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');

  const renewalOrders = useMemo(
    () =>
      orders
        .filter((order) => order.renewalItemId)
        .sort(
          (a, b) =>
            new Date(b.createdAt || 0).getTime() -
            new Date(a.createdAt || 0).getTime(),
        ),
    [orders],
  );

  const pendingByItem = useMemo(
    () =>
      new Map(
        renewalOrders
          .filter((order) => pendingStatuses.has(order.orderStatus))
          .map((order) => [Number(order.renewalItemId), order]),
      ),
    [renewalOrders],
  );

  const renewableServices = useMemo(() => {
    const renewedItems = new Set(
      orders
        .filter((order) => order.renewalItemId && order.orderStatus === 'completed')
        .map((order) => Number(order.renewalItemId)),
    );
    const eligible = services.filter(
      (svc) => svc.orderStatus === 'completed' && !renewedItems.has(Number(svc.itemId)),
    );
    const focusedService = eligible.find((svc) => svc.key === focusedKey);
    return focusedService
      ? [focusedService, ...eligible.filter((svc) => svc !== focusedService)]
      : eligible;
  }, [services, orders, focusedKey]);

  const counts = useMemo(() => {
    let urgent = 0;
    let active = 0;
    let waiting = 0;
    renewableServices.forEach((svc) => {
      if (pendingByItem.has(Number(svc.itemId))) waiting += 1;
      if (svc.state === 'expiring' || svc.state === 'expired') urgent += 1;
      else active += 1;
    });
    return {
      all: renewableServices.length,
      urgent,
      active,
      waiting,
    };
  }, [renewableServices, pendingByItem]);

  const visibleServices = useMemo(() => {
    const keyword = query.trim().toLocaleLowerCase('vi');
    return renewableServices.filter((svc) => {
      const hasPending = pendingByItem.has(Number(svc.itemId));
      if (filter === 'urgent' && !(svc.state === 'expiring' || svc.state === 'expired')) return false;
      if (filter === 'active' && (svc.state === 'expiring' || svc.state === 'expired')) return false;
      if (filter === 'waiting' && !hasPending) return false;
      if (!keyword) return true;
      return svc.productName.toLocaleLowerCase('vi').includes(keyword)
        || svc.packageName.toLocaleLowerCase('vi').includes(keyword)
        || svc.orderCode.toLocaleLowerCase('vi').includes(keyword);
    });
  }, [renewableServices, pendingByItem, filter, query]);

  const handleRenewNow = async (svc, prod, pkg) => {
    if (!prod || !pkg || syncing || renewingKey || pendingByItem.has(Number(svc.itemId))) return;
    setRenewingKey(svc.key);
    try {
      const ok = await addToCart(prod, pkg, svc.quantity);
      if (ok) {
        notify(`Đã chọn gia hạn ${prod.name} (${pkg.name || pkg.label}).`);
        navigate('/checkout', {
          state: {
            renewal: {
              itemId: svc.itemId,
              orderCode: svc.orderCode,
              packageId: pkg.id,
              quantity: svc.quantity,
            },
          },
        });
      }
    } finally {
      setRenewingKey('');
    }
  };

  const filterTabs = [
    { id: 'all', label: 'Tất cả', count: counts.all },
    { id: 'urgent', label: 'Cần gia hạn', count: counts.urgent },
    { id: 'active', label: 'Còn hạn dài', count: counts.active },
    ...(counts.waiting > 0 ? [{ id: 'waiting', label: 'Đang chờ duyệt', count: counts.waiting }] : []),
  ];

  useEffect(() => {
    if (filter === 'waiting' && counts.waiting === 0) {
      setFilter('all');
    }
  }, [filter, counts.waiting]);

  return (
    <section className="acc-section rnw-v2 hp-depth-enter">
      {/* 1. Compact Banner Header */}
      <header className="rnw-v2-banner">
        <div className="rnw-v2-banner__left">
          <span className="rnw-v2-eyebrow">
            <RefreshCw size={13} /> Gia hạn 1 chạm
          </span>
          <h1>Gia hạn gói dịch vụ</h1>
          <p>
            Chọn thời hạn mới và xem trước ngày hết hạn dự kiến — không gián đoạn dữ liệu đang sử dụng.
          </p>
        </div>

        <div className="rnw-v2-banner__actions">
          <Link className="rnw-v2-btn rnw-v2-btn--subtle pressable" to="/services">
            <Layers size={14} /> Gói đang dùng
          </Link>
          {zaloUrl&&<a
            className="rnw-v2-btn rnw-v2-btn--white pressable"
            href={zaloUrl}
            target="_blank"
            rel="noreferrer"
          >
            <img src="/assets/zalo_icon.svg" alt="" /> Gia hạn qua Zalo
          </a>}
        </div>
      </header>

      {/* 2. Summary Stats Strip */}
      <div className="rnw-v2-stats">
        <button
          type="button"
          className={`rnw-v2-stat ${filter === 'all' ? 'is-selected' : ''}`}
          onClick={() => setFilter('all')}
        >
          <div className="rnw-v2-stat__top">
            <span>Gói có thể gia hạn</span>
            <i className="rnw-v2-stat__ico"><Layers size={15} /></i>
          </div>
          <strong>{counts.all}</strong>
          <small>Dịch vụ đã bàn giao</small>
        </button>

        <button
          type="button"
          className={`rnw-v2-stat ${filter === 'urgent' ? 'is-selected' : ''}`}
          onClick={() => setFilter('urgent')}
        >
          <div className="rnw-v2-stat__top">
            <span>Cần gia hạn gấp</span>
            <i className={`rnw-v2-stat__ico ${counts.urgent > 0 ? 'rnw-v2-stat__ico--amber' : 'rnw-v2-stat__ico--green'}`}>
              <AlertCircle size={15} />
            </i>
          </div>
          <strong>{counts.urgent}</strong>
          <small>{counts.urgent > 0 ? 'Sắp hoặc đã hết hạn' : 'Tất cả đang ổn định'}</small>
        </button>

        <button
          type="button"
          className={`rnw-v2-stat ${filter === 'waiting' ? 'is-selected' : ''}`}
          onClick={() => setFilter(counts.waiting > 0 ? 'waiting' : 'all')}
        >
          <div className="rnw-v2-stat__top">
            <span>Đơn gia hạn</span>
            <i className="rnw-v2-stat__ico"><Clock3 size={15} /></i>
          </div>
          <strong>{renewalOrders.length}</strong>
          <small>{counts.waiting > 0 ? `${counts.waiting} đơn đang xử lý` : 'Lịch sử gia hạn'}</small>
        </button>
      </div>

      {/* Urgent Warning Callout */}
      {counts.urgent > 0 && (
        <div className="rnw-alert hp-receipt-enter" role="status">
          <AlertCircle size={18} />
          <div>
            <strong>Bạn có {counts.urgent} dịch vụ sắp hết hạn hoặc đã hết hạn</strong>
            <span>Gia hạn sớm để giữ nguyên tài khoản và tránh gián đoạn công việc.</span>
          </div>
        </div>
      )}

      {/* 3. Filter & Search Toolbar */}
      {renewableServices.length > 0 && (
        <div className="rnw-v2-toolbar">
          <div className="sp-filter-pills rnw-v2-pills" role="tablist" aria-label="Lọc dịch vụ gia hạn">
            {filterTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                className={filter === tab.id ? 'is-active' : ''}
                onClick={() => setFilter(tab.id)}
              >
                {tab.label} <b>{tab.count}</b>
              </button>
            ))}
          </div>

          <label className="sp-ticket-search rnw-v2-search">
            <Search size={14} />
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Tìm tên dịch vụ hoặc mã đơn..."
              aria-label="Tìm kiếm gói gia hạn"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label="Xóa từ khóa">
                <X size={13} />
              </button>
            )}
          </label>
        </div>
      )}

      {/* 4. Renewable Service Cards Grid */}
      {visibleServices.length ? (
        <div className="rnw-grid rnw-v2-grid">
          {visibleServices.map((svc) => {
            const liveProduct = (catalogProducts || []).find((p) =>
              Number(p.id) === Number(svc.productId) || (svc.productSlug && p.slug === svc.productSlug),
            );
            const livePackages = (liveProduct?.packages || []).filter(isAvailable);
            const currentPackage = livePackages.find((pkg) => String(pkg.id) === String(svc.packageId));
            const chosenPkgId = selectedPkgByKey[svc.key] ?? currentPackage?.id ?? livePackages[0]?.id;
            const chosenPkg = livePackages.find((p) => String(p.id) === String(chosenPkgId))
              || currentPackage
              || livePackages[0];
            const duration = parseDuration(chosenPkg?.duration,true);
            const estimatedDate = addServiceDuration(svc.endDate && svc.endDate > new Date() ? svc.endDate : new Date(), duration);
            const estimatedEnd = estimatedDate ? formatServiceDate(estimatedDate) : null;
            const pendingOrder = pendingByItem.get(Number(svc.itemId));
            const isFocused = focusedKey === svc.key;
            const isUnexpiredStack = Boolean(svc.endDate && svc.endDate > new Date());

            return (
              <article
                key={svc.key}
                className={`rnw-card rnw-v2-card rnw-v2-card--${pendingOrder ? 'pending' : svc.state} tactile-3d is-resting ${isFocused ? 'is-focused' : ''}`}
                onPointerMove={renewTilt.onPointerMove}
                onPointerLeave={renewTilt.onPointerLeave}
              >
                <div className="rnw-card__head">
                  <div className="svc-card__brand">
                    <span className="shop-product__logo rnw-v2-logo">
                      <img src={assetUrl(liveProduct?.logo || svc.logo) || '/assets/brand-icon.svg'} alt="" loading="lazy" onError={(e) => { e.currentTarget.src = '/assets/brand-icon.svg'; }} />
                    </span>
                    <div className="svc-card__title">
                      <div className="rnw-v2-title-row">
                        <h3>{svc.productName}</h3>
                        {isFocused && <span className="rnw-v2-focus-tag">Đang chọn</span>}
                      </div>
                      <span>Đang dùng: {svc.packageName}{svc.quantity > 1 ? ` × ${svc.quantity}` : ''}</span>
                    </div>
                  </div>
                  <span className={`svc-pill svc-pill--${pendingOrder ? 'pending' : svc.state}`}>
                    <i /> {pendingOrder ? renewalStatuses[pendingOrder.orderStatus] : svc.state === 'expired' ? 'Cần gia hạn ngay' : svc.stateLabel}
                  </span>
                </div>

                {/* Expiry Progress Block */}
                <div className="rnw-v2-expiry">
                  <div className="rnw-v2-expiry__top">
                    <span className="rnw-v2-expiry__date">
                      <CalendarClock size={14} />
                      {svc.state === 'expired' ? (
                        <>Hết hạn từ <strong>{formatServiceDate(svc.endDate)}</strong></>
                      ) : (
                        <>Hạn dự kiến: <strong>{svc.endDate ? formatServiceDate(svc.endDate) : 'Chưa xác định'}</strong></>
                      )}
                    </span>
                    <small className="rnw-v2-expiry__meta">
                      {svc.state === 'expired' ? 'Đã hết hạn' : remainingTimeLabel(svc.remainingMs)} · #{svc.orderCode}
                    </small>
                  </div>
                  <div className="svc-progress__track" aria-hidden="true">
                    <div
                      className={`svc-progress__fill svc-progress__fill--${svc.state}`}
                      style={{ width: `${svc.remainingPct}%` }}
                    />
                  </div>
                </div>

                {/* Pending Renewal State OR Package Duration Tier Picker */}
                {pendingOrder ? (
                  <div className="rnw-v2-pending-box">
                    <div className="rnw-v2-pending-box__head">
                      <Clock3 size={15} />
                      <strong>Đã gửi yêu cầu gia hạn</strong>
                    </div>
                    <p>
                      Đơn <code>{pendingOrder.orderCode}</code> ({pendingOrder.items?.[0]?.packageName || svc.packageName}) đang ở trạng thái <strong>{renewalStatuses[pendingOrder.orderStatus]}</strong>.
                    </p>
                  </div>
                ) : livePackages.length > 0 ? (
                  <div className="rnw-tiers">
                    <div className="rnw-tiers__head">
                      <small>Chọn gói gia hạn</small>
                      <span>{livePackages.length} lựa chọn</span>
                    </div>
                    {!currentPackage && (
                      <p className="rnw-fallback-note">
                        Gói cũ đã ngừng bán. Hãy chọn gói thay thế phù hợp bên dưới hoặc liên hệ shop.
                      </p>
                    )}
                    <div className="rnw-tier-list">
                      {livePackages.map((pkg) => {
                        const active = String(chosenPkg?.id) === String(pkg.id);
                        const isCurrent = String(pkg.id) === String(svc.packageId);
                        return (
                          <button
                            key={pkg.id}
                            type="button"
                            className={`rnw-tier-btn rnw-v2-tier pressable ${active ? 'is-active' : ''}`}
                            aria-pressed={active}
                            onClick={() => setSelectedPkgByKey((prev) => ({ ...prev, [svc.key]: pkg.id }))}
                          >
                            <span className="rnw-v2-tier__left">
                              <span className={`rnw-v2-radio ${active ? 'is-checked' : ''}`} aria-hidden="true">
                                {active && <Check size={11} strokeWidth={3} />}
                              </span>
                              <span className="rnw-v2-tier__copy">
                                <span className="rnw-v2-tier__name">
                                  {pkg.name || pkg.label}
                                  {isCurrent && <em className="rnw-v2-current-pill">Gói hiện tại</em>}
                                </span>
                                {(pkg.duration || pkg.warrantyDays > 0) && (
                                  <small>
                                    {[
                                      pkg.duration,
                                      warrantyLabel(pkg),
                                    ].filter(Boolean).join(' · ')}
                                  </small>
                                )}
                              </span>
                            </span>
                            <b>{formatCurrency(pkg.price)}</b>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="rnw-fallback-note">
                    Gói sản phẩm hiện không còn mở bán tự động. Nhấn liên hệ để shop báo giá gia hạn riêng.
                  </p>
                )}

                {/* Estimated New Expiry Forecast */}
                {chosenPkg && !pendingOrder && (
                  <div className="rnw-v2-forecast">
                    <CalendarCheck2 size={15} />
                    <span>
                      {estimatedEnd ? (
                        <>
                          {isUnexpiredStack
                            ? 'Gia hạn cộng dồn thời gian còn lại. '
                            : 'Gia hạn tính từ khi kích hoạt lại. '}
                          Hạn mới dự kiến đến <strong>{estimatedEnd}</strong>.
                        </>
                      ) : (
                        'Shop sẽ xác nhận hạn sử dụng mới khi xử lý yêu cầu gia hạn.'
                      )}
                    </span>
                  </div>
                )}

                {/* Action Footer */}
                <div className="rnw-card__foot">
                  <div className="rnw-price-box">
                    <small>{pendingOrder ? renewalStatuses[pendingOrder.orderStatus] : 'Giá gói gia hạn'}</small>
                    <strong>
                      {pendingOrder
                        ? formatCurrency(pendingOrder.total)
                        : chosenPkg
                          ? formatCurrency(Number(chosenPkg.price) * svc.quantity)
                          : '—'}
                    </strong>
                  </div>

                  <div className="rnw-card__btns">
                    {pendingOrder ? (
                      <Link
                        className="button button--primary pressable"
                        to={`/checkout?order=${encodeURIComponent(pendingOrder.orderCode)}`}
                      >
                        Xem đơn gia hạn <ArrowRight size={15} />
                      </Link>
                    ) : liveProduct && chosenPkg ? (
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
                      zaloUrl ? (
                        <a className="button button--primary pressable" href={zaloUrl} target="_blank" rel="noreferrer">
                          Liên hệ cửa hàng
                        </a>
                      ) : (
                        <button type="button" className="button button--primary pressable" disabled onClick={() => notify?.('Cửa hàng chưa cấu hình kênh liên hệ.', 'info')}>
                          Chưa có kênh liên hệ
                        </button>
                      )
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : renewableServices.length ? (
        <div className="acc-empty-card">
          <strong>Không tìm thấy dịch vụ khớp bộ lọc</strong>
          <p>Thử đổi trạng thái lọc hoặc xóa từ khóa tìm kiếm để xem toàn bộ gói có thể gia hạn.</p>
          <button
            type="button"
            className="acc-svc-row__btn"
            onClick={() => { setFilter('all'); setQuery(''); }}
          >
            Xem tất cả gói
          </button>
        </div>
      ) : (
        <div className="acc-empty-card">
          <span className="support-empty__icon"><RefreshCw size={24} /></span>
          <strong>Chưa có dịch vụ nào cần gia hạn</strong>
          <p>Các gói đã bàn giao sẽ tự động hiển thị tại đây để bạn chọn thời hạn mới và gia hạn chỉ trong 1 chạm.</p>
          <div className="rnw-v2-empty-actions">
            <Link to="/" className="button button--primary pressable">
              <Store size={15} /> Chọn gói trên cửa hàng
            </Link>
            <Link to="/services" className="acc-quick-btn pressable">
              <Layers size={14} /> Xem gói đang dùng
            </Link>
          </div>
        </div>
      )}

      {/* 5. Renewal Order History */}
      {renewalOrders.length > 0 && (
        <section className="acc-card-clean">
          <div className="acc-card-clean__head">
            <div>
              <h2>Lịch sử đơn gia hạn</h2>
              <p className="acc-card-clean__sub">
                Theo dõi các yêu cầu gia hạn đã gửi và kiểm tra trạng thái xác nhận.
              </p>
            </div>
            <span className="rnw-v2-count-pill">{renewalOrders.length} đơn</span>
          </div>
          <div className="acc-recent-list">
            {renewalOrders.map((order) => {
              const tone = getRenewalStatusTone(order.orderStatus);
              const firstItem = order.items?.[0];
              const title = [firstItem?.productName, firstItem?.packageName].filter(Boolean).join(' · ') || 'Đơn gia hạn';
              return (
                <Link
                  key={order.id}
                  className="acc-recent-item"
                  to={`/checkout?order=${encodeURIComponent(order.orderCode)}`}
                >
                  <div className="acc-recent-item__left">
                    <div className="acc-recent-item__top">
                      <code>{order.orderCode}</code>
                      <span className={`svc-pill svc-pill--${tone}`}>
                        <i /> {renewalStatuses[order.orderStatus] || order.statusLabel}
                      </span>
                    </div>
                    <strong>{title}</strong>
                    {order.createdAt && (
                      <small>{formatServiceDate(order.createdAt)}</small>
                    )}
                  </div>
                  <div className="acc-recent-item__right">
                    <b>{formatCurrency(order.total)}</b>
                    <ChevronRight size={15} aria-hidden="true" />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </section>
  );
}
