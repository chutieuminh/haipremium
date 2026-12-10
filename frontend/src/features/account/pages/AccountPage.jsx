import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Check,
  ChevronRight,
  Eye,
  EyeOff,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  LockKeyhole,
  Mail,
  Phone,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
  Store,
  UserRound,
  WalletCards,
} from "lucide-react";
import { formatCurrency } from "../../catalog/productData";

import { assetUrl } from "../../../services/api/client";

import SupportCenter from "../../support/components/SupportCenter";
import AccountServices from "../components/AccountServices";
import AccountRenew from "../components/AccountRenew";


const TAB_LABELS = {
  overview: "Tổng quan",
  profile: "Thông tin cá nhân",
  services: "Quản lý dịch vụ",
  renew: "Gia hạn dịch vụ",
  support: "Yêu cầu hỗ trợ",
};

const ACCOUNT_TABS = [
  {
    key: "overview",
    label: TAB_LABELS.overview,
    shortLabel: "Tổng quan",
    Icon: LayoutDashboard,
  },
  {
    key: "profile",
    label: TAB_LABELS.profile,
    shortLabel: "Thông tin",
    Icon: UserRound,
  },
  {
    key: "services",
    label: TAB_LABELS.services,
    shortLabel: "Dịch vụ",
    Icon: Layers,
  },
  {
    key: "renew",
    label: TAB_LABELS.renew,
    shortLabel: "Gia hạn",
    Icon: RefreshCw,
  },
  {
    key: "support",
    label: TAB_LABELS.support,
    shortLabel: "Hỗ trợ",
    Icon: LifeBuoy,
  },
];

import { useAccount } from './useAccount.js';
export default function AccountPage() {
  const navigate = useNavigate();
  const { active, orders, supportRequests, setSupportRequests, loading, loadError, supportLoading, saving, profile, setProfile, passwordForm, setPasswordForm, showPwd, setShowPwd, supportForm, setSupportForm, focusedRenewKey, notify, addToCart, syncing, user, products, selectAccountTab, loadOrders, loadSupport, requestOrderSupport, handleRenewFromService, completedOrders, totalSpent, services, activeServicesCount, urgentRenewCount, openSupportCount, zaloUrl, profileCompletion, profileDirty, saveProfile, changePassword, sendSupport, needsOrders, activeError } = useAccount();
  return (
    <div className="page page--muted account-page acc-page">
      <div className="container account-layout account-layout--no-sidebar">
        <main className="account-main acc-main acc-clean">
          {/* Clean Minimal Account Header + Flush Underline Tabs */}
          <header className="acc-header-clean">
            <div className="acc-header-clean__row">
              <div className="acc-header-clean__identity">
                <div className="acc-header-clean__title-line">
                  <h1>{user?.fullName || "Khách hàng"}</h1>
                  {user?.role === "admin" && (
                    <span className="acc-role-tag">Quản trị</span>
                  )}
                </div>
                <p>
                  {user?.email}
                  {user?.phone ? ` · ${user.phone}` : ""}
                </p>
              </div>

              <div className="acc-header-clean__actions">
                <Link
                  className="acc-quick-btn acc-quick-btn--primary pressable"
                  to="/"
                >
                  <Store size={14} /> Mua thêm gói
                </Link>
              </div>
            </div>

            <nav
              className="acc-tabs-clean"
              aria-label="Điều hướng tài khoản cá nhân"
            >
              {ACCOUNT_TABS.map(({ key, label, shortLabel, Icon }) => {
                const badgeCount =
                  key === "services"
                    ? activeServicesCount
                    : key === "renew"
                      ? urgentRenewCount
                      : key === "support"
                        ? openSupportCount
                        : 0;
                return (
                  <button
                    key={key}
                    type="button"
                    className={active === label ? "is-active" : ""}
                    onClick={() => selectAccountTab(label)}
                  >
                    <Icon size={15} />
                    <span>{shortLabel}</span>
                    {badgeCount > 0 && (
                      <b className={key === "renew" ? "is-urgent" : ""}>
                        {badgeCount}
                      </b>
                    )}
                  </button>
                );
              })}
            </nav>
          </header>

          {activeError && (
            <div role="alert" className="api-warning">
              {activeError}{" "}
              <button
                type="button"
                onClick={
                  active === TAB_LABELS.support
                    ? loadSupport
                    : () => loadOrders({ refresh: true })
                }
              >
                Thử lại
              </button>
            </div>
          )}

          {loading && needsOrders && (
            <div className="loading-panel">Đang tải dữ liệu tài khoản...</div>
          )}

          {/* ================= 1. TỔNG QUAN TÀI KHOẢN ================= */}
          {!loading && !loadError && active === TAB_LABELS.overview && (
            <div className="acc-overview-clean hp-depth-enter">
              {/* 4 Clean Compact KPI Cards */}
              <div className="acc-kpi-clean-grid">
                <button
                  type="button"
                  className="acc-kpi-clean"
                  onClick={() => selectAccountTab(TAB_LABELS.services)}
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
                  onClick={() => selectAccountTab(TAB_LABELS.renew)}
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
                    {urgentRenewCount > 0 ? "Sắp hết hạn" : "Đang ổn định"}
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
                  <small>Đơn hoàn thành</small>
                </div>
              </div>

              {/* Services Clean List */}
              <section className="acc-card-clean">
                <div className="acc-card-clean__head">
                  <h2>Dịch vụ của bạn</h2>
                  <button
                    type="button"
                    onClick={() => selectAccountTab(TAB_LABELS.services)}
                  >
                    Quản lý tất cả <ChevronRight size={15} />
                  </button>
                </div>

                {services.length ? (
                  <div className="acc-svc-rows">
                    {services.slice(0, 4).map((svc) => (
                      <article key={svc.key} className="acc-svc-row">
                        <span className="acc-svc-row__logo">
                          <img src={assetUrl(svc.logo)} alt="" loading="lazy" />
                        </span>
                        <div className="acc-svc-row__info">
                          <strong>{svc.productName}</strong>
                          <small>{svc.packageName}</small>
                        </div>
                        <div className="acc-svc-row__bar" aria-hidden="true">
                          <div className="svc-progress__track">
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
                        </div>
                        <div className="acc-svc-row__actions">
                          <span className={`svc-pill svc-pill--${svc.state}`}>
                            <i /> {svc.stateLabel}
                          </span>
                          <button
                            type="button"
                            className="acc-svc-row__btn"
                            onClick={() => handleRenewFromService(svc)}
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

              {/* Slim Care & Direct Support Strip */}
              <div className="acc-care-strip">
                <div className="acc-care-strip__left">
                  <span className="acc-care-strip__icon">
                    <ShieldCheck size={17} />
                  </span>
                  <div>
                    <strong>Bảo hành 1-1 · Hải Premium Care</strong>
                    <span>
                      Đổi mới hoặc xử lý nhanh nếu tài khoản phát sinh lỗi trong
                      thời hạn gói.
                    </span>
                  </div>
                </div>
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
              </div>
            </div>
          )}

          {/* ================= 2. THÔNG TIN CÁ NHÂN ================= */}
          {active === TAB_LABELS.profile && (
            <section className="acc-focused-wrap hp-depth-enter">
              <div className="acc-card-clean">
                <div className="acc-card-clean__head">
                  <div>
                    <h2>Thông tin cá nhân</h2>
                    <p className="acc-card-clean__sub">
                      Tự động điền khi đặt hàng và dùng để liên hệ bảo hành.
                    </p>
                  </div>
                  <div className="acc-completion">
                    <span>
                      Hoàn thiện <strong>{profileCompletion}%</strong>
                    </span>
                    <div className="acc-completion__bar" aria-hidden="true">
                      <div style={{ width: `${profileCompletion}%` }} />
                    </div>
                  </div>
                </div>

                <form className="acc-form" onSubmit={saveProfile}>
                  <label className="form-field">
                    <span>Họ và tên</span>
                    <div className="input-with-icon">
                      <UserRound size={16} />
                      <input
                        required
                        minLength={2}
                        value={profile.fullName}
                        onChange={(event) =>
                          setProfile({
                            ...profile,
                            fullName: event.target.value,
                          })
                        }
                        placeholder="Nhập họ và tên của bạn"
                      />
                    </div>
                  </label>

                  <label className="form-field">
                    <div className="co-note-head">
                      <span>Email tài khoản</span>
                      <small className="sp-valid-ok">
                        <Check size={12} style={{ verticalAlign: "-2px" }} /> Đã
                        xác thực
                      </small>
                    </div>
                    <div className="input-with-icon acc-input-locked">
                      <Mail size={16} />
                      <input value={user?.email || ""} disabled />
                    </div>
                  </label>

                  <label className="form-field">
                    <span>Số điện thoại / Zalo nhận hỗ trợ</span>
                    <div className="input-with-icon">
                      <Phone size={16} />
                      <input
                        type="tel"
                        value={profile.phone}
                        onChange={(event) =>
                          setProfile({ ...profile, phone: event.target.value })
                        }
                        placeholder="0901 234 567"
                      />
                    </div>
                  </label>

                  <div className="acc-form-foot">
                    <small>
                      {profileDirty
                        ? "Bạn có thay đổi chưa lưu."
                        : "Thông tin đã đồng bộ mới nhất."}
                    </small>
                    <button
                      type="submit"
                      className="button button--primary co-submit-btn pressable"
                      disabled={saving || !profileDirty}
                    >
                      {saving ? (
                        <>
                          <span className="auth-spinner" aria-hidden="true" />{" "}
                          Đang lưu...
                        </>
                      ) : (
                        <>
                          <Check size={15} /> Lưu thay đổi
                        </>
                      )}
                    </button>
                  </div>
                </form>

                <div className="acc-inline-security">
                  <span>
                    <ShieldCheck size={15} /> Phiên đăng nhập được mã hóa an
                    toàn.
                  </span>
                </div>
              </div>
              <div className="acc-card-clean">
                <div className="acc-card-clean__head">
                  <div>
                    <h2>Đổi mật khẩu</h2>
                    <p className="acc-card-clean__sub">
                      Tối thiểu 8 ký tự. Sau khi đổi, hệ thống sẽ yêu cầu đăng
                      nhập lại.
                    </p>
                  </div>
                </div>
                <form className="acc-form" onSubmit={changePassword}>
                  <label className="form-field">
                    <span>Mật khẩu hiện tại</span>
                    <div className="input-with-icon">
                      <LockKeyhole size={16} />
                      <input
                        type={showPwd.current ? "text" : "password"}
                        required
                        value={passwordForm.currentPassword}
                        onChange={(event) =>
                          setPasswordForm({
                            ...passwordForm,
                            currentPassword: event.target.value,
                          })
                        }
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setShowPwd((p) => ({ ...p, current: !p.current }))
                        }
                        aria-label="Hiện/ẩn mật khẩu"
                      >
                        {showPwd.current ? (
                          <EyeOff size={16} />
                        ) : (
                          <Eye size={16} />
                        )}
                      </button>
                    </div>
                  </label>

                  <label className="form-field">
                    <span>Mật khẩu mới</span>
                    <div className="input-with-icon">
                      <LockKeyhole size={16} />
                      <input
                        type={showPwd.next ? "text" : "password"}
                        minLength={8}
                        required
                        value={passwordForm.newPassword}
                        onChange={(event) =>
                          setPasswordForm({
                            ...passwordForm,
                            newPassword: event.target.value,
                          })
                        }
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setShowPwd((p) => ({ ...p, next: !p.next }))
                        }
                        aria-label="Hiện/ẩn mật khẩu mới"
                      >
                        {showPwd.next ? (
                          <EyeOff size={16} />
                        ) : (
                          <Eye size={16} />
                        )}
                      </button>
                    </div>
                  </label>

                  <label className="form-field">
                    <span>Nhập lại mật khẩu mới</span>
                    <div className="input-with-icon">
                      <LockKeyhole size={16} />
                      <input
                        type={showPwd.confirm ? "text" : "password"}
                        minLength={8}
                        required
                        value={passwordForm.confirmPassword}
                        onChange={(event) =>
                          setPasswordForm({
                            ...passwordForm,
                            confirmPassword: event.target.value,
                          })
                        }
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setShowPwd((p) => ({ ...p, confirm: !p.confirm }))
                        }
                        aria-label="Hiện/ẩn mật khẩu xác nhận"
                      >
                        {showPwd.confirm ? (
                          <EyeOff size={16} />
                        ) : (
                          <Eye size={16} />
                        )}
                      </button>
                    </div>
                  </label>

                  <div className="acc-form-foot">
                    <small>
                      Khuyến nghị dùng mật khẩu mạnh, không trùng dịch vụ khác.
                    </small>
                    <button
                      className="button button--primary co-submit-btn pressable"
                      disabled={saving}
                    >
                      {saving ? "Đang cập nhật..." : "Cập nhật mật khẩu"}
                    </button>
                  </div>
                </form>
              </div>
            </section>
          )}

          {/* ================= 3. QUẢN LÝ DỊCH VỤ ================= */}
          {!loading && !loadError && active === TAB_LABELS.services && (
            <AccountServices
              services={services}
              loading={loading}
              onRenewService={handleRenewFromService}
              onSupportOrder={requestOrderSupport}
              notify={notify}
            />
          )}

          {/* ================= 4. GIA HẠN DỊCH VỤ ================= */}
          {!loading && !loadError && active === TAB_LABELS.renew && (
            <AccountRenew
              services={services}
              catalogProducts={products}
              addToCart={addToCart}
              syncing={syncing}
              zaloUrl={zaloUrl}
              focusedKey={focusedRenewKey}
              onSupportOrder={requestOrderSupport}
              notify={notify}
            />
          )}

          {/* ================= 7. YÊU CẦU HỖ TRỢ ================= */}
          {active === TAB_LABELS.support && (
            <SupportCenter
              user={user}
              orders={orders}
              supportRequests={supportRequests}
              setSupportRequests={setSupportRequests}
              supportLoading={supportLoading}
              loadSupport={loadSupport}
              supportForm={supportForm}
              setSupportForm={setSupportForm}
              saving={saving}
              sendSupport={sendSupport}
              zaloUrl={zaloUrl}
              notify={notify}
              onBackToOrders={() => navigate("/orders")}
            />
          )}
        </main>
      </div>
    </div>
  );
}
