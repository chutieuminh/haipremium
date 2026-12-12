import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, Copy } from "lucide-react";

import { formatCurrency } from "../../catalog/productData";
import { ZALO_CONTACT_URL, safeContact } from "../../../shared/constants/contact";
import { createMicroTiltHandlers } from "../../../shared/utils/tactile3d";

const ticketTilt = createMicroTiltHandlers(2.5);

function getTimelineStage(status) {
  if (status === "completed") return 4;
  if (["confirmed", "processing", "paid"].includes(status)) return 3;
  if (status === "cancelled") return -1;
  return 2;
}

export default function OrderReceipt({ settings, navigate, displayedOrder, copiedCode, copyOrderCode }) {
    const stage = getTimelineStage(displayedOrder.orderStatus);
    const isCancelled = stage === -1;
    const isCompleted = stage === 4;
    const zaloUrl = settings.zalo_enabled==='false'?null:safeContact(settings.zalo_url, ZALO_CONTACT_URL);

    return (
      <div className="page page--muted co-page co-v2">
        <div className="co-v2-topbar">
          <Link className="co-v2-back pressable" to="/">
            <ArrowLeft size={15} /> Về cửa hàng
          </Link>

          <ol className="co-v2-stepper" aria-label="Tiến trình đặt hàng">
            <li className="is-done">
              <span>
                <Check size={13} strokeWidth={3} />
              </span>
              <b>Chọn gói</b>
            </li>
            <li className="co-v2-stepper__line is-done" aria-hidden="true" />
            <li className="is-done">
              <span>
                <Check size={13} strokeWidth={3} />
              </span>
              <b>Đặt hàng</b>
            </li>
            <li className="co-v2-stepper__line is-done" aria-hidden="true" />
            <li className={isCompleted ? "is-done" : "is-current"}>
              <span>{isCompleted ? <Check size={13} strokeWidth={3} /> : "3"}</span>
              <b>Hoàn tất</b>
            </li>
          </ol>
        </div>

        <section className="section co-section">
          {settings.order_success_message && !isCompleted && (
            <div className="container">
              <p className="hp-config-text">{settings.order_success_message}</p>
            </div>
          )}
          <div className="container co-success-grid hp-depth-enter">
            {/* Left: 3D Digital Order Receipt Ticket */}
            <article
              className="co-ticket tactile-3d is-resting"
              onPointerMove={ticketTilt.onPointerMove}
              onPointerLeave={ticketTilt.onPointerLeave}
            >
              <div className="co-ticket__head">
                <svg
                  className="co-check-ring"
                  width="48"
                  height="48"
                  viewBox="0 0 52 52"
                  aria-hidden="true"
                >
                  <circle
                    className="co-check-ring__circle"
                    cx="26"
                    cy="26"
                    r="24"
                    fill={isCancelled ? "#fef2f2" : "#ecfdf5"}
                    stroke={isCancelled ? "#dc2626" : "#0f9f6e"}
                    strokeWidth="2.5"
                  />
                  {isCancelled ? (
                    <path
                      className="co-check-ring__tick"
                      fill="none"
                      stroke="#dc2626"
                      strokeWidth="3"
                      strokeLinecap="round"
                      d="M18 18l16 16M34 18l-16 16"
                    />
                  ) : (
                    <path
                      className="co-check-ring__tick"
                      fill="none"
                      stroke="#0f9f6e"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M16 27l7 7 14-15"
                    />
                  )}
                </svg>
                <div>
                  <span
                    className={`co-status-pill co-status-pill--${isCancelled ? "cancelled" : isCompleted ? "completed" : "pending"}`}
                  >
                    ● {displayedOrder.statusLabel || "Chờ xác nhận"}
                  </span>
                  <h2>
                    {isCancelled
                      ? "Đơn hàng đã hủy"
                      : isCompleted
                        ? "Đơn hàng đã hoàn tất!"
                        : "Đã tiếp nhận yêu cầu!"}
                  </h2>
                </div>
              </div>

              <div className="co-code-banner">
                <div className="co-code-banner__top">
                  <small>{displayedOrder.renewalOrderCode ? "Mã đơn gia hạn" : "Mã đơn hàng của bạn"}</small>
                  <button
                    type="button"
                    className={`hp-copy-btn pressable ${copiedCode ? "is-copied" : ""}`}
                    onClick={() => copyOrderCode(displayedOrder.orderCode)}
                  >
                    {copiedCode ? (
                      <>
                        <Check size={13} /> Đã chép
                      </>
                    ) : (
                      <>
                        <Copy size={13} /> Sao chép
                      </>
                    )}
                  </button>
                </div>
                <strong className="co-code-banner__code">{displayedOrder.orderCode}</strong>
                {displayedOrder.renewalOrderCode && <small>Gia hạn từ đơn {displayedOrder.renewalOrderCode}</small>}
              </div>

              <div className="co-ticket__items">
                {(displayedOrder.items || []).map((item) => (
                  <div className="co-ticket__item" key={item.id}>
                    <div>
                      <strong>{item.productName}</strong>
                      <span>
                        {item.packageName} × {item.quantity}
                      </span>
                      {item.components?.length > 0 && <small>Combo gồm: {item.components.map(component => `${component.productName} — ${component.packageName}${component.quantity > 1 ? ` × ${component.quantity}` : ''}`).join('; ')}</small>}
                    </div>
                    <b>{formatCurrency(item.lineTotal)}</b>
                  </div>
                ))}
              </div>

              <div className="co-ticket__meta">
                <div>
                  <span>Ngày tạo đơn</span>
                  <strong>
                    {displayedOrder.createdAt && Number.isFinite(new Date(displayedOrder.createdAt).getTime())
                      ? new Date(displayedOrder.createdAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
                      : "—"}
                  </strong>
                </div>
                {displayedOrder.customerName && (
                  <div>
                    <span>Khách hàng</span>
                    <strong>
                      {displayedOrder.customerName}
                      {displayedOrder.customerPhone
                        ? ` · ${displayedOrder.customerPhone}`
                        : ""}
                    </strong>
                  </div>
                )}
                <div className="co-ticket__total">
                  <span>Tổng giá trị đơn hàng</span>
                  <strong>{formatCurrency(displayedOrder.total)}</strong>
                </div>
              </div>

              {zaloUrl&&<div className="co-quick-contact">
                <small>Muốn duyệt nhanh hơn? Gửi mã đơn trực tiếp qua Zalo:</small>
                <a
                  className="co-zalo-card pressable"
                  href={zaloUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span className="co-zalo-card__icon">
                    <img src="/assets/zalo_icon.svg" alt="Zalo" />
                  </span>
                  <div className="co-zalo-card__copy">
                    <strong>Nhắn Zalo duyệt đơn ngay</strong>
                    <span>
                      <i className="hp-stock-dot" aria-hidden="true" />
                      Gửi mã đơn để shop xác nhận nhanh
                    </span>
                  </div>
                  <span className="co-zalo-card__cta">
                    Mở Zalo <ArrowRight size={14} />
                  </span>
                </a>
              </div>}
            </article>

            {/* Right: 4-Stage Live Order Status Timeline */}
            <aside className="co-timeline-card">
              <h3>Tiến trình xử lý đơn</h3>
              <ol className="co-timeline">
                <li className="is-done">
                  <i className="co-timeline__dot">
                    <Check size={10} />
                  </i>
                  <strong>1. Đã ghi nhận đơn hàng</strong>
                  <span>Hệ thống đã ghi nhận đơn hàng</span>
                </li>
                <li
                  className={
                    isCancelled
                      ? "is-cancelled"
                      : stage > 2
                        ? "is-done"
                        : "is-active"
                  }
                >
                  <i className="co-timeline__dot">
                    {stage > 2 ? <Check size={10} /> : null}
                  </i>
                  <strong>2. Shop xác nhận đơn</strong>
                  <span>
                    {isCancelled
                      ? "Đơn hàng này đã bị hủy."
                      : "Nhân viên kiểm tra kho và liên hệ xác nhận qua Zalo / SĐT."}
                  </span>
                </li>
                <li
                  className={
                    stage > 3
                      ? "is-done"
                      : stage === 3
                        ? "is-active"
                        : "is-upcoming"
                  }
                >
                  <i className="co-timeline__dot">
                    {stage > 3 ? <Check size={10} /> : null}
                  </i>
                  <strong>3. Kích hoạt &amp; Bàn giao</strong>
                  <span>Thông tin tài khoản được gửi an toàn trong mục Dịch vụ.</span>
                </li>
                <li className={stage >= 4 ? "is-done" : "is-upcoming"}>
                  <i className="co-timeline__dot">
                    {stage >= 4 ? <Check size={10} /> : null}
                  </i>
                  <strong>4. Hoàn tất &amp; Hỗ trợ sau bán</strong>
                  <span>Hỗ trợ và bảo hành đúng chính sách gói đã chọn.</span>
                </li>
              </ol>

              <div className="co-timeline-actions">
                <button
                  type="button"
                  className="button button--primary button--block pressable"
                  onClick={() => navigate("/orders")}
                >
                  Theo dõi lịch sử đơn hàng
                </button>
                <Link
                  className="button button--ghost button--block pressable"
                  to="/"
                >
                  Tiếp tục xem cửa hàng
                </Link>
              </div>
            </aside>
          </div>
        </section>
      </div>
    );
  }
