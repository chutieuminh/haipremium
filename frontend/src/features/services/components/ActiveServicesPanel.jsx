import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarClock,
  Check,
  Copy,
  Eye,
  EyeOff,
  Layers,
  Lock,
  Search,
  ShieldCheck,
  Store,
  X,
} from 'lucide-react';
import { api, assetUrl } from "../../../services/api/client";
import { getSupportLinks } from "../../../shared/constants/contact";
import { createMicroTiltHandlers } from "../../../shared/utils/tactile3d";
import { useCatalog } from "../../catalog/CatalogContext";

import { formatServiceDate, remainingTimeLabel } from "../serviceRecords";

const cardTilt = createMicroTiltHandlers(2.2);

const SERVICE_FILTERS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'active', label: 'Đang hoạt động' },
  { id: 'expiring', label: 'Sắp hết hạn' },
  { id: 'expired', label: 'Hết hạn' },
  { id: 'pending', label: 'Chờ kích hoạt' },
];

export default function ActiveServicesPanel({
  services,
  onRenewService,
  notify,
}) {
  const { settings } = useCatalog();
  const { zalo: zaloUrl, telegram: telegramUrl } = getSupportLinks(settings);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [deliveriesByOrder, setDeliveriesByOrder] = useState({});
  const [loadingCode, setLoadingCode] = useState('');
  const [openCode, setOpenCode] = useState('');
  const [revealedMap, setRevealedMap] = useState({});
  const [copiedKey, setCopiedKey] = useState('');
  const [supportKey, setSupportKey] = useState(null);

  const counts = useMemo(() => {
    const map = { all: services.length, active: 0, expiring: 0, expired: 0, pending: 0 };
    services.forEach((s) => {
      if (map[s.state] !== undefined) map[s.state] += 1;
    });
    return map;
  }, [services]);

  const visibleServices = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('vi');
    return services.filter((s) => {
      if (filter !== 'all' && s.state !== filter) return false;
      if (!q) return true;
      return s.productName.toLocaleLowerCase('vi').includes(q)
        || s.packageName.toLocaleLowerCase('vi').includes(q)
        || s.orderCode.toLocaleLowerCase('vi').includes(q);
    });
  }, [services, filter, query]);

  const toggleDeliveries = async (service) => {
    const code = service.orderCode;
    if (openCode === code) {
      setOpenCode('');
      return;
    }
    setOpenCode(code);
    if (deliveriesByOrder[code]) return;
    setLoadingCode(code);
    try {
      const payload = await api.get(`/orders/${encodeURIComponent(code)}/deliveries`, { auth: true });
      setDeliveriesByOrder((prev) => ({ ...prev, [code]: payload.data || [] }));
    } catch (error) {
      notify(error.message || 'Không thể tải thông tin bàn giao.', 'error');
      setOpenCode(current => current === code ? '' : current);
    } finally {
      setLoadingCode('');
    }
  };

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

  return (
    <section className="acc-section hp-depth-enter">
      {/* Header + Filter Toolbar */}
      <div className="acc-section-head acc-section-head--stacked">
        <div className="acc-section-head__top">
          <div>
            <h1><Layers size={18} /> Gói đang sử dụng</h1>
            <p>Theo dõi thời hạn sử dụng, mở khóa thông tin bàn giao bảo mật và yêu cầu bảo hành 1-1.</p>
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

      {visibleServices.length ? (
        <div className="svc-grid">
          {visibleServices.map((svc) => {
            const isCompleted = svc.orderStatus === 'completed';
            const isCredOpen = openCode === svc.orderCode;
            const isLoadingCred = loadingCode === svc.orderCode;
            const deliveries = deliveriesByOrder[svc.orderCode] || [];
            const isRevealed = Boolean(revealedMap[svc.orderCode]);
            const isSupportOpen = supportKey === svc.key;
            const supportId = `warranty-contact-${svc.key}`;

            return (
              <article
                key={svc.key}
                className={`svc-card tactile-3d is-resting svc-card--${svc.state}`}
                onPointerMove={cardTilt.onPointerMove}
                onPointerLeave={cardTilt.onPointerLeave}
              >
                <div className="svc-card__top">
                  <div className="svc-card__brand">
                    <span className="shop-product__logo">
                      <img src={assetUrl(svc.logo)} alt="" loading="lazy" />
                    </span>
                    <div className="svc-card__title">
                      <h3>{svc.productName}</h3>
                      <span>{svc.packageName}{svc.quantity > 1 ? ` × ${svc.quantity}` : ''}</span>
                    </div>
                  </div>
                  <span className={`svc-pill svc-pill--${svc.state}`}>
                    <i /> {svc.stateLabel}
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

                {/* Secure Delivery Credentials Drawer */}
                {isCredOpen && (
                  <div className="svc-cred-drawer hp-receipt-enter">
                    <div className="svc-cred-drawer__head">
                      <span><Lock size={13} /> Thông tin bàn giao bảo mật</span>
                      {deliveries.length > 0 && (
                        <button
                          type="button"
                          className="hp-credential-toggle pressable"
                          onClick={() => setRevealedMap((m) => ({ ...m, [svc.orderCode]: !m[svc.orderCode] }))}
                        >
                          {isRevealed ? <><EyeOff size={12} /> Ẩn bớt</> : <><Eye size={12} /> Hiện thông tin</>}
                        </button>
                      )}
                    </div>

                    {isLoadingCred ? (
                      <div className="svc-cred-empty">Đang giải mã dữ liệu bàn giao an toàn...</div>
                    ) : deliveries.length ? (
                      <div className="svc-cred-list">
                        {deliveries.map((del) => {
                          const rows = [
                            del.loginEmail && ['Email đăng nhập', del.loginEmail],
                            del.loginUsername && ['Tên đăng nhập', del.loginUsername],
                            del.password && ['Mật khẩu', del.password],
                            del.activationCode && ['Mã kích hoạt / Key', del.activationCode],
                            del.recoveryInfo && ['Thông tin khôi phục', del.recoveryInfo],
                            del.additionalInformation && ['Hướng dẫn thêm', del.additionalInformation],
                          ].filter(Boolean);

                          return (
                            <div className="svc-cred-block" key={del.id}>
                              {del.expiresAt && (
                                <small className="svc-cred-exp">
                                  Hạn sử dụng ghi nhận: {formatServiceDate(del.expiresAt)}
                                </small>
                              )}
                              {rows.map(([label, val]) => {
                                const k = `${del.id}-${label}`;
                                return (
                                  <div className="hp-credential-row" key={k}>
                                    <div className="svc-cred-val">
                                      <small>{label}</small>
                                      <span className={`hp-credential-secret ${isRevealed ? 'is-revealed' : ''}`}>
                                        {val}
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      className={`hp-copy-btn pressable ${copiedKey === k ? 'is-copied' : ''}`}
                                      onClick={() => copySecret(k, val, `Đã sao chép ${label.toLowerCase()}.`)}
                                    >
                                      {copiedKey === k ? <><Check size={12} /> Đã chép</> : <><Copy size={12} /> Chép</>}
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="svc-cred-empty">
                        Gói này được kích hoạt trực tiếp trên tài khoản / email cá nhân của bạn hoặc đã bàn giao qua Zalo hỗ trợ.
                      </div>
                    )}
                  </div>
                )}

                {/* Action Row */}
                <div className="svc-card__actions">
                  {isCompleted && (
                    <button
                      type="button"
                      className={`svc-act-btn svc-act-btn--primary pressable ${isCredOpen ? 'is-open' : ''}`}
                      onClick={() => toggleDeliveries(svc)}
                    >
                      {isCredOpen ? 'Ẩn thông tin nhận' : 'Xem tài khoản / Key'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="svc-act-btn pressable"
                    disabled={!isCompleted}
                    onClick={() => onRenewService(svc)}
                  >
                    Gia hạn gói
                  </button>
                  <button
                    type="button"
                    className="svc-act-btn pressable"
                    aria-expanded={isSupportOpen}
                    aria-controls={supportId}
                    onClick={() => setSupportKey((current) => current === svc.key ? null : svc.key)}
                  >
                    {svc.warrantyActive ? 'Bảo hành' : 'Hỗ trợ'}
                  </button>
                </div>
                <div id={supportId} hidden={!isSupportOpen}>
                  {isSupportOpen && (
                    <div className="svc-card__support hp-depth-enter">
                      <a className="svc-act-btn pressable" href={zaloUrl} target="_blank" rel="noreferrer">Liên hệ Zalo</a>
                      <a className="svc-act-btn pressable" href={telegramUrl} target="_blank" rel="noreferrer">Liên hệ Telegram</a>
                      <button
                        type="button"
                        className="svc-act-btn pressable"
                        onClick={() => copySecret(supportId, svc.orderCode, 'Đã sao chép mã đơn.')}
                      >
                        {copiedKey === supportId ? 'Đã sao chép' : 'Sao chép mã đơn'}
                      </button>
                    </div>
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
          <p>Các gói ChatGPT Plus, Microsoft 365, Canva Pro, Autodesk... sau khi đặt mua sẽ hiển thị tập trung tại đây để quản lý thời hạn và nhận bàn giao.</p>
          <Link to="/" className="button button--primary pressable">
            <Store size={15} /> Khám phá cửa hàng
          </Link>
        </div>
      )}
    </section>
  );
}
