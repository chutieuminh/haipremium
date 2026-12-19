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
  Copy,
  Layers,
  RefreshCw,
  Search,
  ShieldCheck,
  Store,
  X,
} from 'lucide-react';
import { assetUrl } from "../../../services/api/client";
import { warrantyLabel } from '../../catalog/packageDisplay';
import { formatCurrency } from "../../catalog/productData";
import { createMicroTiltHandlers } from "../../../shared/utils/tactile3d";
import {
  addServiceDuration,
  formatServiceDate,
  parseDuration,
  remainingTimeLabel,
} from "../serviceRecords";

const cardTilt = createMicroTiltHandlers(2.2);

const SERVICE_FILTERS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'active', label: 'Đang hoạt động' },
  { id: 'expiring', label: 'Sắp hết hạn' },
  { id: 'expired', label: 'Hết hạn' },
  { id: 'pending', label: 'Chờ kích hoạt' },
];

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

export default function ActiveServicesPanel({
  services = [],
  orders = [],
  catalogProducts = [],
  settings = {},
  addToCart,
  syncing,
  zaloUrl,
  focusedKey,
  notify,
}) {
  const navigate = useNavigate();
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [openRenewKey, setOpenRenewKey] = useState(() => focusedKey || '');
  const [selectedPkgByKey, setSelectedPkgByKey] = useState({});
  const [renewingKey, setRenewingKey] = useState('');

  useEffect(() => {
    if (focusedKey) {
      setOpenRenewKey(focusedKey);
    }
  }, [focusedKey]);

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

  const renewedItems = useMemo(
    () =>
      new Set(
        orders
          .filter((order) => order.renewalItemId && order.orderStatus === 'completed')
          .map((order) => Number(order.renewalItemId)),
      ),
    [orders],
  );

  const counts = useMemo(() => {
    const map = { all: services.length, active: 0, expiring: 0, expired: 0, pending: 0 };
    services.forEach((s) => {
      if (map[s.state] !== undefined) map[s.state] += 1;
    });
    return map;
  }, [services]);

  const urgentCount = counts.expiring + counts.expired;

  const visibleServices = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('vi');
    const filtered = services.filter((s) => {
      if (filter !== 'all' && s.state !== filter) return false;
      if (!q) return true;
      return s.productName.toLocaleLowerCase('vi').includes(q)
        || s.packageName.toLocaleLowerCase('vi').includes(q)
        || s.orderCode.toLocaleLowerCase('vi').includes(q);
    });
    if (!focusedKey) return filtered;
    const focused = filtered.find((s) => s.key === focusedKey);
    return focused ? [focused, ...filtered.filter((s) => s !== focused)] : filtered;
  }, [services, filter, query, focusedKey]);

  const copySecret = async (key, value, label = 'Đã sao chép.') => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      notify(label, 'info');
      setTimeout(() => setCopiedKey((c) => (c === key ? '' : c)), 1600);
    } catch {
      notify('Không thể sao chép tự động.', 'error');
    }
  };

  const canRenewService = (svc) =>
    settings[svc.state === 'expired' ? 'renew_after' : 'renew_before'] !== 'false';

  const handleToggleRenew = (svc) => {
    if (openRenewKey === svc.key) {
      setOpenRenewKey('');
      return;
    }
    if (!canRenewService(svc)) {
      notify('Cửa hàng chưa cho phép gia hạn ở trạng thái này.', 'error');
      return;
    }
    setOpenRenewKey(svc.key);
  };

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

  return (
    <section className="acc-section hp-depth-enter">
      {/* Header + Filter Toolbar */}
      <div className="acc-section-head acc-section-head--stacked">
        <div className="acc-section-head__top">
          <div>
            <h1><Layers size={18} /> Gói đang sử dụng</h1>
            <p>Theo dõi thời hạn sử dụng và gia hạn gói dịch vụ nhanh chóng ngay tại đây.</p>
          </div>

          <label className="sp-ticket-search acc-search">
            <Search size={14} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên dịch vụ hoặc mã đơn..."
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label="Xóa tìm kiếm">
                <X size={13} />
              </button>
            )}
          </label>
        </div>

        <div className="sp-filter-pills acc-filter-pills" role="tablist" aria-label="Lọc trạng thái dịch vụ">
          {SERVICE_FILTERS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={filter === opt.id}
              className={filter === opt.id ? 'is-active' : ''}
              onClick={() => setFilter(opt.id)}
            >
              {opt.label} <b>{counts[opt.id]}</b>
            </button>
          ))}
        </div>
      </div>

      {/* Urgent Warning Callout */}
      {urgentCount > 0 && (
        <div className="rnw-alert hp-receipt-enter" role="status">
          <AlertCircle size={18} />
          <div>
            <strong>Bạn có {urgentCount} dịch vụ sắp hết hạn hoặc đã hết hạn</strong>
            <span>Chọn &ldquo;Gia hạn gói&rdquo; ngay bên dưới để giữ nguyên tài khoản và tránh gián đoạn công việc.</span>
          </div>
        </div>
      )}

      {visibleServices.length ? (
        <div className="svc-grid">
          {visibleServices.map((svc) => {
            const isCompleted = svc.orderStatus === 'completed';
            const pendingOrder = pendingByItem.get(Number(svc.itemId));
            const isAlreadyRenewed = renewedItems.has(Number(svc.itemId));
            const isRenewAllowed = canRenewService(svc);
            const isRenewOpen = openRenewKey === svc.key && isCompleted && !pendingOrder && !isAlreadyRenewed && isRenewAllowed;
            const liveProduct = (catalogProducts || []).find((p) =>
              Number(p.id) === Number(svc.productId) || (svc.productSlug && p.slug === svc.productSlug),
            );
            const livePackages = (liveProduct?.packages || []).filter(isAvailable);
            const currentPackage = livePackages.find((pkg) => String(pkg.id) === String(svc.packageId));
            const chosenPkgId = selectedPkgByKey[svc.key] ?? currentPackage?.id ?? livePackages[0]?.id;
            const chosenPkg = livePackages.find((p) => String(p.id) === String(chosenPkgId))
              || currentPackage
              || livePackages[0];
            const duration = parseDuration(chosenPkg?.duration, true);
            const estimatedDate = addServiceDuration(svc.endDate && svc.endDate > new Date() ? svc.endDate : new Date(), duration);
            const estimatedEnd = estimatedDate ? formatServiceDate(estimatedDate) : null;
            const isUnexpiredStack = Boolean(svc.endDate && svc.endDate > new Date());
            const isFocused = focusedKey === svc.key;

            return (
              <article
                key={svc.key}
                className={`svc-card tactile-3d is-resting svc-card--${pendingOrder ? 'pending' : svc.state} ${isFocused ? 'is-focused' : ''}`}
                onPointerMove={cardTilt.onPointerMove}
                onPointerLeave={cardTilt.onPointerLeave}
              >
                <div className="svc-card__top">
                  <div className="svc-card__brand">
                    <span className="shop-product__logo">
                      <img src={assetUrl(liveProduct?.logo || svc.logo) || '/assets/brand-icon.svg'} alt="" loading="lazy" onError={(e) => { e.currentTarget.src = '/assets/brand-icon.svg'; }} />
                    </span>
                    <div className="svc-card__title">
                      <h3>{svc.productName}</h3>
                      <span>{svc.packageName}{svc.quantity > 1 ? ` × ${svc.quantity}` : ''}</span>
                    </div>
                  </div>
                  <span className={`svc-pill svc-pill--${pendingOrder ? 'pending' : svc.state}`}>
                    <i /> {pendingOrder ? renewalStatuses[pendingOrder.orderStatus] : svc.stateLabel}
                  </span>
                </div>

                <div className="svc-card__meta">
                  <div>
                    <small>Mã đơn</small>
                    <button
                      type="button"
                      className="svc-code-btn"
                      onClick={() => copySecret(`code-${svc.key}`, svc.orderCode, `Đã chép mã ${svc.orderCode}.`)}
                      title="Bấm để sao chép mã đơn"
                    >
                      {svc.orderCode} {copiedKey === `code-${svc.key}` ? <Check size={11} /> : <Copy size={11} />}
                    </button>
                  </div>
                  <div>
                    <small>Loại gói</small>
                    <strong>{svc.accountType}</strong>
                  </div>
                  <div>
                    <small>Bảo hành</small>
                    <strong><ShieldCheck size={12} /> {svc.warrantyDays === 0 ? "Không bảo hành" : svc.warrantyMode === "full" ? "Trọn thời hạn" : svc.warrantyDays == null ? "Chưa xác định" : `${svc.warrantyDays} ngày`}</strong>
                    {svc.warrantyEndDate && <small title={formatServiceDate(svc.warrantyEndDate)}>{svc.warrantyActive ? remainingTimeLabel(svc.warrantyRemainingMs) : 'Đã hết bảo hành'}</small>}
                  </div>
                </div>

                {/* Remaining Time Bar */}
                <div className="svc-progress">
                  <div className="svc-progress__row">
                    <span><CalendarClock size={13} /> Bắt đầu: {formatServiceDate(svc.startDate)}</span>
                    <strong>
                      {svc.state === 'pending'
                        ? 'Đang chờ bàn giao'
                        : svc.state === 'expired'
                          ? `Hết hạn ${formatServiceDate(svc.endDate)}`
                          : svc.endDate ? `${svc.expiryEstimated ? "Dự kiến đến" : "Đến"} ${formatServiceDate(svc.endDate)} (${remainingTimeLabel(svc.remainingMs).toLowerCase()})` : 'Chưa xác định hạn'}
                    </strong>
                  </div>
                  <div className="svc-progress__track" aria-hidden="true">
                    <div
                      className={`svc-progress__fill svc-progress__fill--${svc.state}`}
                      style={{ width: `${svc.remainingPct}%` }}
                    />
                  </div>
                </div>

                {/* Pending Renewal State */}
                {pendingOrder && (
                  <div className="rnw-v2-pending-box hp-receipt-enter">
                    <div className="rnw-v2-pending-box__head">
                      <Clock3 size={15} />
                      <strong>Đã gửi yêu cầu gia hạn</strong>
                    </div>
                    <p>
                      Đơn <code>{pendingOrder.orderCode}</code> ({pendingOrder.items?.[0]?.packageName || svc.packageName}) đang ở trạng thái <strong>{renewalStatuses[pendingOrder.orderStatus]}</strong>.
                    </p>
                  </div>
                )}

                {/* Inline Renewal Package Picker */}
                {isRenewOpen && (
                  <div className="svc-cred-drawer hp-receipt-enter">
                    {livePackages.length > 0 ? (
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
                                        {[pkg.duration, warrantyLabel(pkg)].filter(Boolean).join(' · ')}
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

                    {chosenPkg && (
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

                    <div className="rnw-card__foot">
                      <div className="rnw-price-box">
                        <small>Giá gói gia hạn</small>
                        <strong>
                          {chosenPkg
                            ? formatCurrency(Number(chosenPkg.price) * svc.quantity)
                            : '—'}
                        </strong>
                      </div>

                      <div className="rnw-card__btns">
                        {liveProduct && chosenPkg ? (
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
                        ) : zaloUrl ? (
                          <a className="button button--primary pressable" href={zaloUrl} target="_blank" rel="noreferrer">
                            Liên hệ cửa hàng
                          </a>
                        ) : (
                          <button
                            type="button"
                            className="button button--primary pressable"
                            disabled
                            onClick={() => notify?.('Cửa hàng chưa cấu hình kênh liên hệ.', 'info')}
                          >
                            Chưa có kênh liên hệ
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Action Row */}
                <div className="svc-card__actions svc-card__actions--single">
                  {pendingOrder ? (
                    <Link
                      className="svc-act-btn svc-act-btn--primary pressable"
                      to={`/checkout?order=${encodeURIComponent(pendingOrder.orderCode)}`}
                    >
                      Xem đơn gia hạn <ArrowRight size={14} />
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className={`svc-act-btn ${isCompleted && !isAlreadyRenewed ? 'svc-act-btn--primary' : ''} pressable ${isRenewOpen ? 'is-open' : ''}`}
                      disabled={!isCompleted || isAlreadyRenewed}
                      onClick={() => handleToggleRenew(svc)}
                    >
                      <RefreshCw size={14} />{' '}
                      {isAlreadyRenewed
                        ? 'Đã gia hạn'
                        : isRenewOpen
                          ? 'Thu gọn gia hạn'
                          : 'Gia hạn gói'}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : services.length ? (
        <div className="acc-empty-card">
          <strong>Không tìm thấy dịch vụ khớp bộ lọc</strong>
          <p>Thử đổi trạng thái lọc hoặc xóa từ khóa tìm kiếm.</p>
          <button type="button" className="support-refresh-btn pressable" onClick={() => { setFilter('all'); setQuery(''); }}>
            Xem tất cả dịch vụ
          </button>
        </div>
      ) : (
        <div className="acc-empty-card">
          <span className="support-empty__icon"><Layers size={24} /></span>
          <strong>Bạn chưa có dịch vụ nào</strong>
          <p>Các gói ChatGPT Plus, Microsoft 365, Canva Pro, Autodesk... sau khi đặt mua sẽ hiển thị tập trung tại đây để quản lý thời hạn và gia hạn.</p>
          <Link to="/" className="button button--primary pressable">
            <Store size={15} /> Khám phá cửa hàng
          </Link>
        </div>
      )}

      {/* Renewal Order History */}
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
