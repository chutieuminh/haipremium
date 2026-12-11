import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { Check, CheckCircle2, Clock3, Copy, Layers, Mail, Package, Pencil, Phone, Send, Trash2, UserRound, X, XCircle } from 'lucide-react';

import { formatCurrency } from "../../catalog/productData";

import { useModalFocus } from '../shared/Shared';
import { STATUS_LABELS_VI, normalizeStatusGroup, getOrderBadgeClass } from './orders.helpers.js';

export default function OrderDetailModal({ order, busy = false, onClose, onEdit, onConfirm, onDeliver, onRetryTelegram, onCancel, onCopy, copiedCode }) {
  const modalRef = useRef(null);
  useModalFocus(modalRef, onClose, false);

  const group = normalizeStatusGroup(order.orderStatus);
  const isCancelled = group === 'cancelled';
  const stepIndex = group === 'completed' ? 3 : group === 'processing' ? 2 : 1;
  const steps = ['Đã đặt đơn', 'Đang xử lý', 'Hoàn thành'];
  const items = Array.isArray(order.items) ? order.items : [];

  return createPortal(
    <div className="admin-modal-backdrop" onClick={onClose}>
      <section
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Chi tiết đơn ${order.orderCode}`}
        tabIndex={-1}
        className="admin-panel admin-crud-modal ao-detail-modal"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="admin-panel__head admin-modal-head ao-detail-modal__head">
          <div className="ao-detail-modal__title">
            <div className="ao-detail-modal__code-row">
              <h2>Chi tiết đơn hàng</h2>
              <span className={getOrderBadgeClass(order.orderStatus)}>
                {order.statusLabel || STATUS_LABELS_VI[group]}
              </span>
            </div>
            <div className="ao-detail-modal__sub">
              <code title={order.orderCode}>{order.orderCode}</code>
              <button
                type="button"
                className="ao-copy-btn"
                onClick={() => onCopy(order.orderCode)}
                title="Sao chép mã đơn"
              >
                {copiedCode === order.orderCode ? <Check size={13} /> : <Copy size={13} />}
                {copiedCode === order.orderCode ? 'Đã chép' : 'Chép mã'}
              </button>
            </div>
          </div>
          <button type="button" className="admin-modal-close" aria-label="Đóng" title="Đóng" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {!isCancelled ? (
          <div className="ao-stepper" aria-label="Tiến độ đơn hàng">
            {steps.map((label, idx) => {
              const num = idx + 1;
              const isDone = stepIndex > num;
              const isActive = stepIndex === num;
              return (
                <div key={label} className={`ao-stepper__step ${isDone ? 'is-done' : ''} ${isActive ? 'is-active' : ''}`}>
                  <span className="ao-stepper__dot">{isDone ? <Check size={12} /> : num}</span>
                  <small>{label}</small>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="ao-cancelled-banner">
            <XCircle size={16} />
            <span>Đơn hàng này đã bị hủy. Lịch sử giao dịch vẫn được lưu giữ để đối soát.</span>
          </div>
        )}

        <div className="ao-detail-body">
          <div className="ao-detail-card">
            <div className="ao-detail-card__head">
              <UserRound size={15} />
              <h3>Thông tin khách hàng</h3>
            </div>
            <div className="ao-detail-customer">
              <strong>{order.customerName || 'Khách hàng'}</strong>
              <span><Mail size={12} /> {order.customerEmail || '-'}</span>
            </div>
            <dl className="ao-detail-meta">
              {order.renewalOrderCode && (
                <div>
                  <dt>Gia hạn từ đơn</dt>
                  <dd>{order.renewalOrderCode}</dd>
                </div>
              )}
              <div>
                <dt><Phone size={12} /> Điện thoại</dt>
                <dd>{order.customerPhone || '-'}</dd>
              </div>
              <div>
                <dt><Clock3 size={12} /> Thời gian tạo</dt>
                <dd>{order.createdAt ? new Date(order.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '-'}</dd>
              </div>
              <div>
                <dt><Layers size={12} /> Số lượng mục</dt>
                <dd>{items.length} gói</dd>
              </div>
              {order.couponCode && (
                <div>
                  <dt>Mã giảm giá</dt>
                  <dd><code>{order.couponCode}</code></dd>
                </div>
              )}
            </dl>
          </div>

          <div className="ao-detail-card">
            <div className="ao-detail-card__head">
              <Package size={15} />
              <h3>Sản phẩm &amp; thanh toán</h3>
            </div>
            {items.length > 0 ? (
              <div className="ao-detail-items">
                {items.map((item) => (
                  <article key={item.id || `${item.productName}-${item.packageName}`}>
                    <div className="ao-detail-item__top">
                      <div className="ao-detail-item__copy">
                        <strong>{item.productName || 'Sản phẩm'}</strong>
                        <small>
                          {item.packageName || 'Gói tiêu chuẩn'} · SL {item.quantity || 1} × {formatCurrency(item.unitPrice)}
                        </small>
                      </div>
                      <b>{formatCurrency(item.lineTotal)}</b>
                    </div>
                    {Array.isArray(item.components) && item.components.length > 0 && (
                      <div className="ao-detail-combo-box">
                        <span className="ao-detail-combo-label">
                          Gồm {item.components.length} gói trong combo
                        </span>
                        <ul className="ao-detail-combo-list">
                          {item.components.map((c, cIdx) => (
                            <li key={`${c.productName}-${c.packageName}-${cIdx}`}>
                              <strong>{c.productName}</strong>
                              <span> — {c.packageName}{c.quantity > 1 ? ` ×${c.quantity}` : ''}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <p className="ao-detail-empty">Không có dữ liệu sản phẩm chi tiết.</p>
            )}

            {items.some((item) => item.activatedAt || item.expiresAt || item.warrantyExpiresAt) && (
              <div className="ao-detail-meta">
                {items.filter((item) => item.activatedAt || item.expiresAt || item.warrantyExpiresAt).map((item) => (
                  <div key={item.id}>
                    <dt>{items.length > 1 ? `Thời hạn · ${item.packageName}` : 'Thời hạn dịch vụ'}</dt>
                    <dd>
                      {item.activatedAt && <div>Kích hoạt: {new Date(item.activatedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</div>}
                      {item.expiresAt && <div>Hết hạn: {new Date(item.expiresAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</div>}
                      {item.warrantyExpiresAt && <div>Bảo hành đến: {new Date(item.warrantyExpiresAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</div>}
                    </dd>
                  </div>
                ))}
              </div>
            )}
            <div className="hp-admin-line">
              <small>Telegram</small>
              <strong>
                {order.telegramPending
                  ? (Number(order.telegramAttempts) > 0 ? 'Chờ gửi lại' : 'Chờ gửi')
                  : Number(order.telegramAttempts) > 0 ? 'Đã gửi' : 'Không có trạng thái gửi'}
              </strong>
              {order.telegramPending && onRetryTelegram && (
                <button
                  type="button"
                  className="ao-foot-btn ao-foot-btn--ghost"
                  disabled={busy}
                  onClick={() => onRetryTelegram(order)}
                >
                  Gửi lại Telegram
                </button>
              )}
            </div>
            <div className="ao-detail-totals">
              <div>
                <span>Tạm tính</span>
                <b>{formatCurrency(order.subtotal ?? order.total)}</b>
              </div>
              {Number(order.discountAmount || 0) > 0 && (
                <div className="is-discount">
                  <span>Giảm giá</span>
                  <b>-{formatCurrency(order.discountAmount)}</b>
                </div>
              )}
              <div className="is-grand">
                <span>Tổng thanh toán</span>
                <strong>{formatCurrency(order.total)}</strong>
              </div>
            </div>
          </div>
        </div>

        {(order.note || order.internalNote) && (
          <div className="ao-detail-notes">
            {order.note && (
              <div className="ao-note-box">
                <small>Ghi chú khách hàng</small>
                <p>{order.note}</p>
              </div>
            )}
            {order.internalNote && (
              <div className="ao-note-box is-internal">
                <small>Ghi chú nội bộ</small>
                <p>{order.internalNote}</p>
              </div>
            )}
          </div>
        )}

        <div className="ao-detail-footer">
          <div className="ao-detail-footer__left">
            {!['completed', 'cancelled'].includes(group) && (
              <button type="button" className="ao-foot-btn ao-foot-btn--danger pressable" disabled={busy} onClick={() => onCancel(order)}>
                <Trash2 size={14} /> Hủy đơn
              </button>
            )}
          </div>
          <div className="ao-detail-footer__right">
            <button type="button" className="ao-foot-btn ao-foot-btn--ghost pressable" disabled={busy} onClick={() => onEdit(order)}>
              <Pencil size={14} /> Chỉnh sửa
            </button>
            {group === 'pending' && (
              <button type="button" className="ao-foot-btn ao-foot-btn--primary pressable" disabled={busy} onClick={() => onConfirm(order)}>
                <CheckCircle2 size={14} /> Xác nhận đơn
              </button>
            )}
            {group === 'completed' && items.length===1 && <button type="button" className="ao-foot-btn ao-foot-btn--ghost pressable" disabled={busy} onClick={()=>onDeliver(order)}>Cập nhật thời hạn</button>}
            {group === 'processing' && (
              <button type="button" className="ao-foot-btn ao-foot-btn--deliver pressable" disabled={busy} onClick={() => onDeliver(order)}>
                <Send size={14} /> Xác nhận bàn giao
              </button>
            )}
          </div>
        </div>
      </section>
    </div>,
    document.body,
  );
}
