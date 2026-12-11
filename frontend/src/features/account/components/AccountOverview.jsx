import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Check, ChevronRight, Layers, Phone, ReceiptText, RefreshCw, ShieldCheck, WalletCards } from "lucide-react";
import { formatCurrency } from "../../catalog/productData";
import { displayDate, orderLabel, orderState } from "../../orders/orderHistory";
import { assetUrl } from "../../../services/api/client";
import { TAB_LABELS } from "../accountTabs";

import { formatServiceDate, remainingTimeLabel } from "../../services/serviceRecords";

function summarizeOrder(order) {
  const items = Array.isArray(order?.items) ? order.items : [];
  if (!items.length) return "Đơn hàng dịch vụ số";
  const first = items[0];
  const base = [first.productName, first.packageName].filter(Boolean).join(" · ");
  const extra = items.length > 1 ? ` (+${items.length - 1} gói)` : "";
  return `${base || "Sản phẩm"}${extra}`;
}

function serviceTimeNote(svc) {
  if (svc.state === "pending") return "Đang chờ bàn giao";
  if (svc.state === "expired") {
    return `Hết hạn ${formatServiceDate(svc.endDate)}`;
  }
  return svc.endDate ? `${remainingTimeLabel(svc.remainingMs)} · đến ${formatServiceDate(svc.endDate)}` : remainingTimeLabel(null);
}

export default function AccountOverview({
  orders, completedOrders, totalSpent, services, activeServicesCount,
  urgentRenewCount, zaloUrl, profileCompletion, user, selectAccountTab,
}) {
  const navigate = useNavigate();
  const recentOrders = useMemo(
    () =>
      [...orders]
        .sort(
          (a, b) =>
            new Date(b.createdAt || 0).getTime() -
            new Date(a.createdAt || 0).getTime(),
        )
        .slice(0, 3),
    [orders],
  );

  return (
    <div className="acc-overview-clean hp-depth-enter">
      {/* 4 Balanced KPI Stat Cards */}
      <div className="acc-kpi-clean-grid">
        <button
          type="button"
          className="acc-kpi-clean"
          onClick={() => navigate("/services")}
        >
          <div className="acc-kpi-clean__top">
            <span>Dịch vụ đang dùng</span>
            <i className="acc-kpi-clean__ico acc-kpi-clean__ico--green">
              <Layers size={15} />
            </i>
          </div>
          <strong>{activeServicesCount}</strong>
          <small>{services.length} gói đã đăng ký</small>
        </button>

        <button
          type="button"
          className="acc-kpi-clean"
          onClick={() => navigate("/renew")}
        >
          <div className="acc-kpi-clean__top">
            <span>Cần gia hạn</span>
            <i
              className={`acc-kpi-clean__ico ${urgentRenewCount > 0 ? "acc-kpi-clean__ico--amber" : ""}`}
            >
              <RefreshCw size={15} />
            </i>
          </div>
          <strong>{urgentRenewCount}</strong>
          <small>
            {urgentRenewCount > 0 ? "Sắp hoặc đã hết hạn" : "Đang ổn định"}
          </small>
        </button>

        <button
          type="button"
          className="acc-kpi-clean"
          onClick={() => navigate("/orders")}
        >
          <div className="acc-kpi-clean__top">
            <span>Đơn hàng</span>
            <i className="acc-kpi-clean__ico">
              <ReceiptText size={15} />
            </i>
          </div>
          <strong>{orders.length}</strong>
          <small>{completedOrders.length} hoàn thành</small>
        </button>

        <div className="acc-kpi-clean">
          <div className="acc-kpi-clean__top">
            <span>Tổng chi tiêu</span>
            <i className="acc-kpi-clean__ico">
              <WalletCards size={15} />
            </i>
          </div>
          <strong>{formatCurrency(totalSpent)}</strong>
          <small>Đơn đã hoàn thành</small>
        </div>
      </div>

      {/* 2-Column Scientific Overview Workspace (1-Col on Mobile) */}
      <div className="acc-ov-grid">
        <div className="acc-ov-main">
          {/* Active Services Card */}
          <section className="acc-card-clean">
            <div className="acc-card-clean__head">
              <div>
                <h2>Dịch vụ của bạn</h2>
                <p className="acc-card-clean__sub">
                  Theo dõi trạng thái và thời hạn sử dụng các gói đang có.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate("/services")}
              >
                Quản lý tất cả <ChevronRight size={15} />
              </button>
            </div>

            {services.length ? (
              <div className="acc-svc-rows">
                {services.slice(0, 4).map((svc) => (
                  <article key={svc.key} className="acc-svc-row">
                    <span className="acc-svc-row__logo">
                      <img
                        src={assetUrl(svc.logo)}
                        alt=""
                        loading="lazy"
                      />
                    </span>
                    <div className="acc-svc-row__info">
                      <strong>{svc.productName}</strong>
                      <small>{svc.packageName}</small>
                      <div className="acc-svc-row__progress">
                        <div
                          className="svc-progress__track"
                          aria-hidden="true"
                        >
                          <div
                            className={`svc-progress__fill svc-progress__fill--${svc.state}`}
                            style={{
                              width:
                                svc.state === "pending"
                                  ? "25%"
                                  : `${svc.remainingPct}%`,
                            }}
                          />
                        </div>
                        <span>{serviceTimeNote(svc)}</span>
                      </div>
                    </div>
                    <div className="acc-svc-row__actions">
                      <span className={`svc-pill svc-pill--${svc.state}`}>
                        <i /> {svc.stateLabel}
                      </span>
                      <button
                        type="button"
                        className="acc-svc-row__btn"
                        onClick={() => navigate(`/renew?service=${encodeURIComponent(svc.key)}`)}
                      >
                        Gia hạn
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="acc-inline-empty">
                <span>Bạn chưa đăng ký dịch vụ nào.</span>
                <Link to="/">Mở cửa hàng ngay →</Link>
              </div>
            )}
          </section>

          {/* Recent Orders Card */}
          <section className="acc-card-clean">
            <div className="acc-card-clean__head">
              <div>
                <h2>Đơn hàng gần đây</h2>
                <p className="acc-card-clean__sub">
                  {orders.length > 0
                    ? `Hiển thị ${recentOrders.length} giao dịch mới nhất.`
                    : "Lịch sử giao dịch của bạn sẽ hiển thị tại đây."}
                </p>
              </div>
              <Link className="acc-head-link" to="/orders">
                Xem tất cả <ChevronRight size={15} />
              </Link>
            </div>

            {recentOrders.length ? (
              <div className="acc-recent-list">
                {recentOrders.map((order) => {
                  const st = orderState(order.orderStatus);
                  const pillTone =
                    st === "completed"
                      ? "active"
                      : st === "cancelled"
                        ? "expired"
                        : st === "pending"
                          ? "expiring"
                          : "pending";
                  return (
                    <button
                      key={order.id}
                      type="button"
                      className="acc-recent-item"
                      onClick={() => navigate("/orders")}
                    >
                      <div className="acc-recent-item__left">
                        <div className="acc-recent-item__top">
                          <code>{order.orderCode}</code>
                          <span className={`svc-pill svc-pill--${pillTone}`}>
                            <i /> {order.statusLabel || orderLabel(order)}
                          </span>
                        </div>
                        <strong>{summarizeOrder(order)}</strong>
                        <small>{displayDate(order.createdAt)}</small>
                      </div>
                      <div className="acc-recent-item__right">
                        <b>{formatCurrency(order.total)}</b>
                        <ChevronRight size={15} aria-hidden="true" />
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="acc-inline-empty">
                <span>Bạn chưa có đơn hàng nào.</span>
                <Link to="/">Khám phá dịch vụ →</Link>
              </div>
            )}
          </section>
        </div>

        {/* Right Utility Rail: Profile Health + Care Support */}
        <aside className="acc-ov-side">
          <section className="acc-card-clean acc-side-panel">
            <div className="acc-side-panel__head">
              <h3>Hồ sơ &amp; Bảo mật</h3>
              <span className="acc-pct-badge">{profileCompletion}%</span>
            </div>

            <div className="acc-completion__bar" aria-hidden="true">
              <div style={{ width: `${profileCompletion}%` }} />
            </div>

            <ul className="acc-checklist">
              <li className="is-done">
                <Check size={14} />
                <span>Email tài khoản đã xác thực</span>
              </li>
              <li className={user?.phone ? "is-done" : ""}>
                {user?.phone ? (
                  <Check size={14} />
                ) : (
                  <Phone size={14} />
                )}
                <span>
                  {user?.phone
                    ? `SĐT/Zalo: ${user.phone}`
                    : "Chưa cập nhật SĐT / Zalo nhận hỗ trợ"}
                </span>
              </li>
              <li className="is-done">
                <ShieldCheck size={14} />
                <span>Phiên đăng nhập được mã hóa an toàn</span>
              </li>
            </ul>

            <button
              type="button"
              className="acc-side-btn pressable"
              onClick={() => selectAccountTab(TAB_LABELS.profile)}
            >
              <span>Cập nhật thông tin &amp; mật khẩu</span>
              <ChevronRight size={15} />
            </button>
          </section>

          <section className="acc-care-card">
            <div className="acc-care-card__top">
              <span className="acc-care-strip__icon">
                <ShieldCheck size={18} />
              </span>
              <div>
                <strong>Hải Premium Care · Bảo hành 1-1</strong>
                <p>
                  Đổi mới hoặc xử lý nhanh nếu tài khoản phát sinh lỗi
                  trong thời hạn gói.
                </p>
              </div>
            </div>

            <div className="acc-care-card__actions">
              <a
                className="acc-care-strip__zalo pressable"
                href={zaloUrl}
                target="_blank"
                rel="noreferrer"
              >
                <img src="/assets/zalo_icon.svg" alt="" />
                <span>Hỗ trợ Zalo</span>
                <ArrowRight size={13} />
              </a>
              <button
                type="button"
                className="acc-care-card__more"
                onClick={() => selectAccountTab(TAB_LABELS.support)}
              >
                Kênh hỗ trợ khác
              </button>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
