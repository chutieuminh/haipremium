import { useState } from "react";
import { lines } from "../../../shared/utils/websiteSettings";
import ConfirmDialog from "../../../shared/components/ConfirmDialog";
import { warrantyLabel } from "../../catalog/packageDisplay";
import { useCatalog } from "../../catalog/CatalogContext";
import OrderReceipt from "./OrderReceipt.jsx";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Mail,
  Phone,
  ShieldCheck,
  Tag,
  UserRound,
  X,
} from "lucide-react";

import { assetUrl } from "../../../services/api/client";
import { formatCurrency } from "../../catalog/productData";

import { createMicroTiltHandlers } from "../../../shared/utils/tactile3d";

const receiptTilt = createMicroTiltHandlers(2.4);

const QUICK_NOTES = [
  {
    label: "Nâng cấp chính chủ trên mail này",
    text: "Nâng cấp chính chủ trên email mình đã điền.",
  },
  { label: "Liên hệ qua Zalo", text: "Liên hệ xác nhận giúp mình qua Zalo." },
  {
    label: "Cần hướng dẫn kích hoạt",
    text: "Cần gửi kèm hướng dẫn đăng nhập chi tiết.",
  },
];

import { useCheckout } from "./useCheckout.js";
export default function CheckoutPage() {
  const [confirmAbandonOpen, setConfirmAbandonOpen] = useState(false);
  const { products } = useCatalog();
  const {
    cart,
    cartTotal,
    syncing,
    syncError,
    refreshRemoteState,
    user,
    settings,
    navigate,
    couponInput,
    setCouponInput,
    appliedCode,
    discount,
    validCoupon,
    couponError,
    couponLoading,
    orderCode,
    displayedOrder,
    orderError,
    submitting,
    recovering,
    recoveryMessage,
    setRecoveryMessage,
    recoveryNotFound,
    savePending,
    recover,
    copiedCode,
    form,
    setForm,
    rollingFinalTotal,
    copyOrderCode,
    toggleQuickNote,
    applyInlineCoupon,
    clearCoupon,
    submit,
    renewal,
    renewalMismatch,
  } = useCheckout();
  if (orderCode && !displayedOrder) {
    return (
      <div className="page section">
        <div className="container loading-panel">
          {orderError || "Đang tải đơn hàng..."}{" "}
          {orderError && <Link to="/orders">Lịch sử đơn hàng</Link>}
        </div>
      </div>
    );
  }

  if (displayedOrder)
    return (
      <OrderReceipt
        settings={settings}
        navigate={navigate}
        displayedOrder={displayedOrder}
        copiedCode={copiedCode}
        copyOrderCode={copyOrderCode}
      />
    );

  if (syncError)
    return (
      <div className="page section">
        <div className="container api-warning" role="alert">
          <span>{syncError}</span>
          <button type="button" onClick={refreshRemoteState}>
            Thử lại
          </button>
        </div>
      </div>
    );
  if (!cart.length && !syncing && !recoveryMessage && !recovering) {
    return (
      <div className="page section">
        <div className="container empty-state">
          <h1>Chưa chọn sản phẩm</h1>
          <Link
            to={renewal ? "/services" : "/"}
            className="button button--primary"
          >
            {renewal ? "Chọn lại gói gia hạn" : "Về cửa hàng"}
          </Link>
        </div>
      </div>
    );
  }

  const ordersDisabled = settings.orders_enabled === "false";
  const submitDisabled =
    ordersDisabled ||
    submitting ||
    recovering ||
    syncing ||
    couponLoading ||
    cart.length !== 1 ||
    renewalMismatch ||
    Boolean(appliedCode && !validCoupon);

  return (
    <div className="page page--muted co-page co-v2">
      <div className="co-v2-topbar">
        <Link className="co-v2-back pressable" to={renewal ? "/services" : "/"}>
          <ArrowLeft size={15} />{" "}
          {renewal ? "Quay lại gói đang sử dụng" : "Quay lại cửa hàng"}
        </Link>

        <ol className="co-v2-stepper" aria-label="Tiến trình đặt hàng">
          <li className="is-done">
            <span>
              <Check size={13} strokeWidth={3} />
            </span>
            <b>Chọn gói</b>
          </li>
          <li className="co-v2-stepper__line is-done" aria-hidden="true" />
          <li className="is-current">
            <span>2</span>
            <b>Đặt hàng</b>
          </li>
          <li className="co-v2-stepper__line" aria-hidden="true" />
          <li>
            <span>3</span>
            <b>Hoàn tất</b>
          </li>
        </ol>
      </div>

      <form className="section co-section" onSubmit={submit}>
        <div className="container">
          {ordersDisabled && (
            <p className="co-status-note" role="status">
              Cửa hàng đang tạm dừng nhận đơn mới.
            </p>
          )}
          {settings.order_instructions && (
            <p className="hp-config-text">{settings.order_instructions}</p>
          )}
          {settings.payment_instructions && (
            <p className="hp-config-text">{settings.payment_instructions}</p>
          )}
          {settings.order_processing && (
            <p className="hp-config-text">
              Thời gian xử lý dự kiến: {settings.order_processing}
            </p>
          )}
          {renewal && (
            <p
              className="co-status-note"
              role={renewalMismatch ? "alert" : undefined}
            >
              {renewalMismatch ? (
                "Gói trong giỏ đã thay đổi. Vui lòng chọn lại gói từ trang Gia hạn."
              ) : (
                <>
                  Gia hạn cho đơn <strong>{renewal.orderCode}</strong>
                </>
              )}
            </p>
          )}
          {recovering && (
            <p className="co-status-note" role="status">
              Đang kiểm tra trạng thái yêu cầu trước...
            </p>
          )}
          {recoveryMessage && (
            <div className="api-warning co-recovery-banner" role="alert">
              <span>{recoveryMessage}</span>
              <div className="co-recovery-banner__actions">
                <button
                  type="button"
                  disabled={recovering}
                  onClick={() => recover()}
                >
                  Kiểm tra lại
                </button>
                <Link to="/orders">Lịch sử đơn hàng</Link>
                <button
                  type="button"
                  disabled={recovering || submitting || !recoveryNotFound}
                  onClick={() => setConfirmAbandonOpen(true)}
                >
                  Bắt đầu yêu cầu mới
                </button>
              </div>
            </div>
          )}

          <div className="co-layout">
            {/* Hero Order Summary Card (First on Mobile, Sticky Right on Desktop) */}
            <aside
              className="co-receipt co-summary-v2 tactile-3d is-resting"
              onPointerMove={receiptTilt.onPointerMove}
              onPointerLeave={receiptTilt.onPointerLeave}
            >
              <div className="co-hero-items">
                {cart.map((item) => {
                  const catalogProd = products.find(
                    (p) => Number(p.id) === Number(item.productId),
                  );
                  const catalogPkg = catalogProd?.packages?.find(
                    (pkg) => String(pkg.id) === String(item.packageId),
                  );
                  const itemWarranty = catalogPkg
                    ? warrantyLabel(catalogPkg)
                    : "Theo chính sách gói";
                  return (
                    <article className="co-hero-item" key={item.key}>
                      <div className="co-hero-item__logo">
                        <img
                          src={assetUrl(item.logo) || "/assets/brand-icon.svg"}
                          alt={item.name}
                        />
                      </div>
                      <div className="co-hero-item__body">
                        <strong className="co-hero-item__name">
                          {item.name}
                        </strong>
                        <span className="co-hero-item__pkg">
                          {item.packageLabel}
                        </span>
                        <div className="co-hero-item__meta">
                          Đơn giá: <b>{formatCurrency(item.price)}</b>
                          {item.quantity > 1 && (
                            <span> · SL {item.quantity}</span>
                          )}
                        </div>
                        {item.components?.length > 0 && (
                          <small className="co-hero-item__combo">
                            Combo:{" "}
                            {item.components
                              .map(
                                (component) =>
                                  `${component.productName} — ${component.packageName}${component.quantity > 1 ? ` × ${component.quantity}` : ""}`,
                              )
                              .join("; ")}
                          </small>
                        )}
                        <div className="co-hero-item__status">
                          Không thu phí trước · {itemWarranty}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              <div className="co-hero-pay">
                <span className="co-hero-pay__label">Số tiền thanh toán</span>
                <div className="co-hero-pay__row">
                  <strong className="co-hero-pay__amount">
                    {formatCurrency(rollingFinalTotal)}
                  </strong>
                  {discount > 0 && (
                    <>
                      <del className="co-hero-pay__old">
                        {formatCurrency(cartTotal)}
                      </del>
                      <span className="co-hero-pay__saved">
                        -{formatCurrency(discount)}
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Inline Coupon Input */}
              <div className="co-coupon co-coupon--v2">
                <div className="co-coupon__row">
                  <div className="co-coupon__input-wrap">
                    <Tag size={14} />
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(event) => setCouponInput(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          applyInlineCoupon();
                        }
                      }}
                      placeholder="Nhập mã ưu đãi (nếu có)"
                      aria-label="Mã ưu đãi"
                    />
                    {(couponInput || appliedCode) && (
                      <button
                        type="button"
                        className="co-coupon__clear"
                        onClick={clearCoupon}
                        aria-label="Xóa mã ưu đãi"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    className="co-coupon__apply pressable"
                    disabled={couponLoading || !couponInput.trim()}
                    onClick={applyInlineCoupon}
                  >
                    {couponLoading ? "..." : "Áp dụng"}
                  </button>
                </div>
                {appliedCode && !validCoupon && !couponLoading && (
                  <p className="co-coupon__msg is-error" role="alert">
                    {couponError || "Mã ưu đãi không còn hợp lệ."}
                  </p>
                )}
                {validCoupon && (
                  <p className="co-coupon__msg is-ok">
                    ✓ Đã áp dụng mã <strong>{validCoupon}</strong>
                  </p>
                )}
              </div>

              {cart.length > 1 && (
                <p className="co-coupon__msg is-error" role="alert">
                  Mỗi yêu cầu hiện hỗ trợ 1 dòng gói. Vui lòng{" "}
                  <Link to="/">điều chỉnh trong cửa hàng</Link>.
                </p>
              )}

              <div className="co-desktop-submit">
                <button
                  className="button button--primary button--large button--block co-submit-btn"
                  type="submit"
                  disabled={submitDisabled}
                >
                  {submitting ? (
                    <>
                      <span className="auth-spinner" aria-hidden="true" /> Đang
                      gửi yêu cầu...
                    </>
                  ) : (
                    <>
                      Gửi yêu cầu đặt hàng <ArrowRight size={17} />
                    </>
                  )}
                </button>
                <p className="co-receipt__secure">
                  <ShieldCheck size={15} /> Bảo mật thông tin · Xác nhận xong
                  mới thanh toán
                </p>
              </div>
            </aside>

            {/* Contact Form Card + 3-Step Trust Strip */}
            <div className="co-main">
              <section className="co-card co-card--v2">
                <div className="co-card__head">
                  <div className="co-card__title">
                    <h2>Thông tin nhận tài khoản</h2>
                  </div>
                  {user && (
                    <span className="co-autofill-pill">
                      <Check size={12} /> Dùng thông tin có sẵn
                    </span>
                  )}
                </div>

                <div className="form-grid">
                  <label className="form-field form-field--full">
                    <span>Họ và tên</span>
                    <div className="input-with-icon">
                      <UserRound size={16} />
                      <input
                        required
                        value={form.name}
                        onChange={(event) =>
                          setForm({ ...form, name: event.target.value })
                        }
                        placeholder="Nguyễn Văn A"
                      />
                    </div>
                  </label>

                  <label className="form-field">
                    <span>Email nhận dịch vụ</span>
                    <div className="input-with-icon">
                      <Mail size={16} />
                      <input
                        type="email"
                        required
                        value={form.email}
                        onChange={(event) =>
                          setForm({ ...form, email: event.target.value })
                        }
                        placeholder="email@example.com"
                      />
                    </div>
                  </label>

                  <label className="form-field">
                    <span>Số điện thoại / Zalo</span>
                    <div className="input-with-icon">
                      <Phone size={16} />
                      <input
                        type="tel"
                        minLength={8}
                        maxLength={30}
                        required
                        value={form.phone}
                        onChange={(event) =>
                          setForm({ ...form, phone: event.target.value })
                        }
                        placeholder="0901 234 567"
                      />
                    </div>
                  </label>

                  <div className="form-field form-field--full">
                    <div className="co-note-head">
                      <span>Ghi chú (không bắt buộc)</span>
                    </div>
                    <div className="co-note-chips">
                      {(settings.quick_notes?.trim()
                        ? lines(settings.quick_notes).map((text) => ({
                            label: text,
                            text,
                          }))
                        : QUICK_NOTES
                      ).map((chip) => {
                        const active = form.note.includes(chip.text);
                        return (
                          <button
                            key={chip.label}
                            type="button"
                            className={`co-note-chip pressable ${active ? "is-picked" : ""}`}
                            onClick={() => toggleQuickNote(chip.text)}
                          >
                            {chip.label}
                          </button>
                        );
                      })}
                    </div>
                    <textarea
                      rows="2"
                      value={form.note}
                      onChange={(event) =>
                        setForm({ ...form, note: event.target.value })
                      }
                      placeholder="Nhập yêu cầu riêng cho đơn hàng..."
                    />
                  </div>
                </div>

                <div className="co-mobile-submit">
                  <button
                    className="button button--primary button--large button--block co-submit-btn"
                    type="submit"
                    disabled={submitDisabled}
                  >
                    {submitting ? (
                      <>
                        <span className="auth-spinner" aria-hidden="true" />{" "}
                        Đang gửi yêu cầu...
                      </>
                    ) : (
                      <>
                        Gửi yêu cầu đặt hàng <ArrowRight size={17} />
                      </>
                    )}
                  </button>
                  <p className="co-receipt__secure">
                    <ShieldCheck size={14} /> Không thu phí trước · Hỗ trợ theo
                    chính sách gói
                  </p>
                  <Link className="co-mobile-back" to="/">
                    <ArrowLeft size={14} /> Quay lại chọn gói khác
                  </Link>
                </div>
              </section>

              <section
                className="co-process-bar"
                aria-label="Quy trình xử lý không thu phí trước"
              >
                <article>
                  <span>1</span>
                  <div>
                    <strong>Gửi yêu cầu trước</strong>
                    <small>Không cần chuyển khoản ngay khi đặt.</small>
                  </div>
                </article>
                <article>
                  <span>2</span>
                  <div>
                    <strong>Tư vấn & Chốt gói</strong>
                    <small>Liên hệ Zalo kiểm tra thông tin.</small>
                  </div>
                </article>
                <article>
                  <span className="is-green">3</span>
                  <div>
                    <strong>Nhận tài khoản</strong>
                    <small>Bàn giao nhanh, bảo hành đúng cam kết.</small>
                  </div>
                </article>
              </section>
            </div>
          </div>
        </div>
      </form>
      <ConfirmDialog
        open={confirmAbandonOpen}
        title="Bỏ theo dõi yêu cầu trước?"
        message="Hãy đối chiếu lịch sử đơn hàng trước khi bắt đầu yêu cầu mới để tránh trùng đơn."
        confirmLabel="Bắt đầu yêu cầu mới"
        cancelLabel="Quay lại"
        onCancel={() => setConfirmAbandonOpen(false)}
        onConfirm={() => {
          setConfirmAbandonOpen(false);
          savePending(null);
          setRecoveryMessage("");
        }}
      />
    </div>
  );
}
