import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Copy,
  LifeBuoy,
  MessageSquareReply,
  MessageSquareText,
  Package,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Tag,
  X,
} from 'lucide-react';
import { assetUrl } from "../../../services/api/client";
import { SupportImagePicker, SupportImages } from './SupportImages';
import { formatCurrency } from "../../catalog/productData";
import { createMicroTiltHandlers } from "../../../shared/utils/tactile3d";

const ticketTilt = createMicroTiltHandlers(2.1);

const SUPPORT_TEMPLATES = [
  {
    id: 'warranty',
    label: 'Bảo hành 1 đổi 1',
    subject: 'Bảo hành 1 đổi 1',
    buildMessage: (order, email) => [
      order ? `- Mã đơn hàng: ${order.orderCode}` : '- Sản phẩm / Gói: ',
      `- Email / Tài khoản đang dùng: ${email || ''}`,
      '- Mô tả lỗi gặp phải: ',
    ].join('\n'),
  },
  {
    id: 'login',
    label: 'Lỗi đăng nhập / kích hoạt',
    subject: 'Lỗi đăng nhập / kích hoạt',
    buildMessage: (order, email) => [
      order ? `- Mã đơn hàng: ${order.orderCode}` : '- Sản phẩm / Gói: ',
      `- Email đăng nhập: ${email || ''}`,
      '- Thiết bị đang dùng & thông báo lỗi hiển thị: ',
    ].join('\n'),
  },
  {
    id: 'progress',
    label: 'Hỏi tiến độ xử lý đơn',
    subject: 'Hỏi tiến độ xử lý đơn',
    buildMessage: (order) =>
      order
        ? `Chào shop, mình muốn kiểm tra tiến độ xác nhận và bàn giao cho đơn ${order.orderCode}. Mong shop hỗ trợ sớm nhé.`
        : 'Chào shop, mình muốn kiểm tra tiến độ xác nhận đơn hàng gần nhất. Mong shop hỗ trợ giúp mình nhé.',
  },
  {
    id: 'guide',
    label: 'Cần hướng dẫn sử dụng',
    subject: 'Cần hướng dẫn sử dụng',
    buildMessage: (order) => [
      order ? `- Đơn hàng: ${order.orderCode}` : '- Sản phẩm cần hướng dẫn: ',
      '- Bước mình đang gặp vướng mắc: ',
    ].join('\n'),
  },
  {
    id: 'renew',
    label: 'Gia hạn / đổi gói',
    subject: 'Yêu cầu gia hạn hoặc đổi gói',
    buildMessage: (order, email) => [
      order ? `- Đơn hàng cũ: ${order.orderCode}` : '- Gói đang sử dụng: ',
      `- Email tài khoản: ${email || ''}`,
      '- Gói muốn gia hạn / chuyển sang: ',
    ].join('\n'),
  },
];

const SUPPORT_STATUS = {
  open: { label: 'Chờ xử lý', tone: 'pending', step: 1 },
  pending: { label: 'Chờ xử lý', tone: 'pending', step: 1 },
  in_progress: { label: 'Đang xử lý', tone: 'processing', step: 2 },
  processing: { label: 'Đang xử lý', tone: 'processing', step: 2 },
  resolved: { label: 'Đã giải quyết', tone: 'resolved', step: 3 },
  completed: { label: 'Đã giải quyết', tone: 'resolved', step: 3 },
  closed: { label: 'Đã đóng', tone: 'closed', step: 3 },
};

const FILTER_OPTIONS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'open', label: 'Chờ xử lý' },
  { id: 'in_progress', label: 'Đang xử lý' },
  { id: 'resolved', label: 'Đã giải quyết' },
  { id: 'closed', label: 'Đã đóng' },
];

const getStatusInfo = (status) =>
  SUPPORT_STATUS[String(status || '').toLowerCase()] || { label: status || 'Chờ xử lý', tone: 'pending', step: 1 };

import { useSupportCenter } from './useSupportCenter.js';
export default function SupportCenter({
  user,
  orders,
  supportRequests,
  setSupportRequests,
  supportLoading,
  loadSupport,
  supportForm,
  setSupportForm,
  saving,
  sendSupport,
  zaloUrl,
  notify,
  onBackToOrders,
}) {
  const { images, setImages, orderPickerOpen, setOrderPickerOpen, orderQuery, setOrderQuery, ticketFilter, setTicketFilter, ticketQuery, setTicketQuery, expandedId, setExpandedId, copiedId, closingId, setLastTemplateText, pickerRef, formRef, selectedOrder, filteredOrders, counts, visibleTickets, applyTemplate, selectOrder, handleCopy, closeTicket, followUpTicket, subjectLen, messageLen, isValid, msgPct, onSubmit } = useSupportCenter({ user, orders, supportRequests, setSupportRequests, supportLoading, loadSupport, supportForm, setSupportForm, saving, sendSupport, zaloUrl, notify, onBackToOrders });
  return (
    <section className="support-center hp-depth-enter">
      {/* Header + 4 Mini KPI Metrics */}
      <div className="support-center__header">
        <div className="support-center__title">
          <button type="button" className="co-back-btn pressable" onClick={onBackToOrders}>
            <ArrowLeft size={14} /> Đơn hàng
          </button>
          <div>
            <h2>Trung tâm Yêu cầu hỗ trợ</h2>
            <p>Chọn đơn hàng, điền mẫu nhanh 1 chạm và theo dõi phản hồi trực tiếp từ kỹ thuật.</p>
          </div>
        </div>

        <div className="support-kpi-strip" aria-label="Thống kê yêu cầu hỗ trợ">
          <div>
            <strong>{counts.all}</strong>
            <span>Tổng số</span>
          </div>
          <div className="is-pending">
            <strong>{counts.open}</strong>
            <span>Chờ xử lý</span>
          </div>
          <div className="is-processing">
            <strong>{counts.in_progress}</strong>
            <span>Đang xử lý</span>
          </div>
          <div className="is-resolved">
            <strong>{counts.resolved}</strong>
            <span>Đã xong</span>
          </div>
        </div>
      </div>

      <div className="support-grid">
        {/* LEFT COLUMN: SMART INTERACTIVE SUPPORT FORM */}
        <div className="support-form-card" ref={formRef}>
          <div className="support-card-head">
            <span className="support-card-head__icon"><LifeBuoy size={18} /></span>
            <div>
              <h3>Tạo yêu cầu hỗ trợ mới</h3>
              <p>Bấm chọn chủ đề nhanh để tự điền sẵn mẫu thông tin cần thiết.</p>
            </div>
            {(supportForm.subject || supportForm.message || supportForm.orderId) && (
              <button
                type="button"
                className="support-clear-draft pressable"
                onClick={() => {
                  setSupportForm({ subject: '', message: '', orderId: '' });
                  setImages([]);
                  setLastTemplateText('');
                }}
              >
                Xóa nháp
              </button>
            )}
          </div>

          <form className="support-form" onSubmit={onSubmit}>
            {/* Custom Visual Order Picker */}
            <div className="form-field" ref={pickerRef}>
              <span>Đơn hàng liên quan</span>
              <div className="sp-picker">
                <button
                  type="button"
                  className={`sp-picker__trigger ${orderPickerOpen ? 'is-open' : ''}`}
                  onClick={() => setOrderPickerOpen((open) => !open)}
                  aria-expanded={orderPickerOpen}
                >
                  {selectedOrder ? (
                    <span className="sp-picker__selected">
                      <img
                        src={assetUrl(selectedOrder.items?.[0]?.product?.logo || '/assets/brand-icon.svg')}
                        alt=""
                      />
                      <span>
                        <b>{selectedOrder.items?.[0]?.productName || 'Đơn hàng số'}</b>
                        <small>{selectedOrder.orderCode} · {formatCurrency(selectedOrder.total)}</small>
                      </span>
                    </span>
                  ) : (
                    <span className="sp-picker__placeholder">
                      <Package size={16} /> Không chọn đơn hàng cụ thể (bấm để chọn từ {orders.length} đơn)
                    </span>
                  )}
                  <ChevronDown size={16} className="sp-picker__arrow" />
                </button>

                {selectedOrder && (
                  <button
                    type="button"
                    className="sp-picker__clear"
                    onClick={() => selectOrder(null)}
                    aria-label="Bỏ chọn đơn hàng"
                  >
                    <X size={14} />
                  </button>
                )}

                {orderPickerOpen && (
                  <div className="sp-picker__menu hp-receipt-enter">
                    <div className="sp-picker__search">
                      <Search size={14} />
                      <input
                        type="text"
                        value={orderQuery}
                        onChange={(e) => setOrderQuery(e.target.value)}
                        placeholder="Tìm mã đơn hoặc tên sản phẩm..."
                      />
                    </div>
                    <div className="sp-picker__list">
                      <button
                        type="button"
                        className={`sp-picker__opt ${!selectedOrder ? 'is-active' : ''}`}
                        onClick={() => selectOrder(null)}
                      >
                        <span className="sp-picker__opt-icon"><Package size={15} /></span>
                        <div>
                          <strong>Không gắn đơn hàng cụ thể</strong>
                          <small>Dành cho câu hỏi chung hoặc tư vấn gói</small>
                        </div>
                        {!selectedOrder && <Check size={15} />}
                      </button>

                      {filteredOrders.map((o) => {
                        const first = o.items?.[0];
                        const active = String(o.id) === String(supportForm.orderId);
                        return (
                          <button
                            key={o.id}
                            type="button"
                            className={`sp-picker__opt ${active ? 'is-active' : ''}`}
                            onClick={() => selectOrder(o)}
                          >
                            <img
                              className="sp-picker__opt-logo"
                              src={assetUrl(first?.product?.logo || '/assets/brand-icon.svg')}
                              alt=""
                            />
                            <div>
                              <strong>{first?.productName || 'Đơn hàng số'}</strong>
                              <small>{o.orderCode} · {formatCurrency(o.total)}</small>
                            </div>
                            {active && <Check size={15} />}
                          </button>
                        );
                      })}
                      {!filteredOrders.length && (
                        <div className="sp-picker__empty">Không tìm thấy đơn hàng khớp từ khóa.</div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Smart Issue Templates (auto-fills subject + helpful message template) */}
            <div className="form-field">
              <div className="co-note-head">
                <span>Chủ đề & mẫu nội dung nhanh</span>
              </div>
              <div className="co-note-chips">
                {SUPPORT_TEMPLATES.map((tpl) => {
                  const picked = supportForm.subject.startsWith(tpl.subject);
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      className={`co-note-chip pressable ${picked ? 'is-picked' : ''}`}
                      onClick={() => applyTemplate(tpl)}
                    >
                      {tpl.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Subject */}
            <label className="form-field">
              <div className="co-note-head">
                <span>Tiêu đề yêu cầu</span>
                <small className={subjectLen >= 3 ? 'sp-valid-ok' : ''}>
                  {subjectLen >= 3 ? '✓ Hợp lệ' : 'Tối thiểu 3 ký tự'}
                </small>
              </div>
              <div className="input-with-icon">
                <Tag size={16} />
                <input
                  required
                  minLength={3}
                  maxLength={190}
                  value={supportForm.subject}
                  onChange={(event) => setSupportForm({ ...supportForm, subject: event.target.value })}
                  placeholder="Ví dụ: Bảo hành 1 đổi 1 gói Canva Pro..."
                />
              </div>
            </label>

            {/* Message + Live Progress Meter */}
            <label className="form-field">
              <div className="co-note-head">
                <span>Nội dung chi tiết</span>
                <small className={messageLen >= 10 ? 'sp-valid-ok' : ''}>
                  {messageLen >= 10 ? `✓ Đủ chi tiết (${messageLen} ký tự)` : `${messageLen}/10 ký tự tối thiểu`}
                </small>
              </div>
              <textarea
                required
                minLength={10}
                maxLength={5000}
                rows="5"
                value={supportForm.message}
                onChange={(event) => setSupportForm({ ...supportForm, message: event.target.value })}
                placeholder="Mô tả rõ lỗi gặp phải, email tài khoản hoặc thời điểm phát sinh để shop xử lý ngay..."
              />
              <div className="sp-char-bar" aria-hidden="true">
                <div className={`sp-char-bar__fill ${messageLen >= 10 ? 'is-ok' : ''}`} style={{ width: `${msgPct}%` }} />
              </div>
            </label>

            <SupportImagePicker files={images} onChange={setImages} disabled={saving} notify={notify}/>
            <button
              className="button button--primary button--large button--block co-submit-btn"
              type="submit"
              disabled={saving || !isValid}
            >
              {saving ? (
                <><span className="auth-spinner" aria-hidden="true" /> Đang gửi yêu cầu...</>
              ) : (
                <><Send size={16} /> Gửi yêu cầu hỗ trợ</>
              )}
            </button>
          </form>
        </div>

        {/* RIGHT COLUMN: URGENT ZALO + FILTERABLE INTERACTIVE TICKETS */}
        <div className="support-side">
          <a className="co-zalo-card pressable" href={zaloUrl} target="_blank" rel="noreferrer">
            <span className="co-zalo-card__icon">
              <img src="/assets/zalo_icon.svg" alt="Zalo" />
            </span>
            <div className="co-zalo-card__copy">
              <strong>Cần hỗ trợ gấp qua Zalo?</strong>
              <span>
                <i className="hp-stock-dot" aria-hidden="true" />
                Trực tuyến 08:00 – 23:00 · Phản hồi nhanh
              </span>
            </div>
            <span className="co-zalo-card__cta">
              Mở Zalo <ArrowRight size={14} />
            </span>
          </a>

          <div className="support-history-card">
            <div className="support-history-head">
              <div>
                <h3><MessageSquareText size={16} /> Yêu cầu đã gửi</h3>
                <small>Tìm kiếm, lọc trạng thái và xem phản hồi kỹ thuật</small>
              </div>
              <button
                type="button"
                className="support-refresh-btn pressable"
                onClick={loadSupport}
                disabled={supportLoading}
              >
                <RefreshCw size={13} className={supportLoading ? 'is-spinning' : ''} /> Làm mới
              </button>
            </div>

            {/* Search & Status Filter Toolbar */}
            {supportRequests.length > 0 && (
              <div className="sp-ticket-toolbar">
                <label className="sp-ticket-search">
                  <Search size={14} />
                  <input
                    type="text"
                    value={ticketQuery}
                    onChange={(e) => setTicketQuery(e.target.value)}
                    placeholder="Tìm theo tiêu đề, nội dung, mã đơn..."
                  />
                  {ticketQuery && (
                    <button type="button" onClick={() => setTicketQuery('')} aria-label="Xóa tìm kiếm">
                      <X size={13} />
                    </button>
                  )}
                </label>

                <div className="sp-filter-pills" role="tablist" aria-label="Lọc trạng thái yêu cầu">
                  {FILTER_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      aria-selected={ticketFilter === opt.id}
                      className={ticketFilter === opt.id ? 'is-active' : ''}
                      onClick={() => setTicketFilter(opt.id)}
                    >
                      {opt.label} <b>{counts[opt.id]}</b>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {supportLoading ? (
              <div className="support-empty">
                <span className="notification-spinner" />
                <p>Đang tải danh sách yêu cầu...</p>
              </div>
            ) : visibleTickets.length ? (
              <div className="support-ticket-list">
                {visibleTickets.map((request) => {
                  const st = getStatusInfo(request.status);
                  const linkedOrder = orders.find((o) => String(o.id) === String(request.orderId));
                  const isExpanded = expandedId === request.id || visibleTickets.length === 1;
                  const canClose = String(request.status || '').toLowerCase() !== 'closed';

                  return (
                    <article
                      key={request.id}
                      className={`support-ticket tactile-3d is-resting ${isExpanded ? 'is-expanded' : ''}`}
                      onPointerMove={ticketTilt.onPointerMove}
                      onPointerLeave={ticketTilt.onPointerLeave}
                    >
                      <div className="support-ticket__head">
                        <div className="support-ticket__title-wrap">
                          <span className="support-ticket__id">#SR-{request.id}</span>
                          <strong>{request.subject}</strong>
                        </div>
                        <span className={`support-status support-status--${st.tone}`}>{st.label}</span>
                      </div>

                      <div className="support-ticket__meta">
                        {linkedOrder && (
                          <button
                            type="button"
                            className="support-ticket__order"
                            onClick={() => handleCopy(`order-${request.id}`, linkedOrder.orderCode, `Đã sao chép mã đơn ${linkedOrder.orderCode}.`)}
                            title="Bấm để sao chép mã đơn"
                          >
                            {copiedId === `order-${request.id}` ? <Check size={11} /> : <Copy size={11} />}
                            {linkedOrder.orderCode}
                          </button>
                        )}
                        {request.createdAt && (
                          <time>
                            <Clock3 size={12} /> {new Date(request.createdAt).toLocaleString('vi-VN')}
                          </time>
                        )}
                        {request.adminReply && (
                          <span className="support-ticket__replied-tag">
                            <CheckCircle2 size={12} /> Có phản hồi
                          </span>
                        )}
                      </div>

                      {/* 3-Step Visual Progress inside Ticket */}
                      <div className="sp-ticket-progress" aria-label="Tiến độ xử lý yêu cầu">
                        <span className={st.step >= 1 ? 'is-done' : ''}>1. Đã gửi</span>
                        <i className={st.step >= 2 ? 'is-done' : ''} />
                        <span className={st.step >= 2 ? 'is-done' : ''}>2. Đang xử lý</span>
                        <i className={st.step >= 3 ? 'is-done' : ''} />
                        <span className={st.step >= 3 ? 'is-done' : ''}>3. Hoàn tất</span>
                      </div>

                      <p className={`support-ticket__msg ${isExpanded ? '' : 'is-clamped'}`}>
                        {request.message}
                      </p>
                      <SupportImages requestId={request.id} attachments={request.attachments}/>

                      {request.adminReply && (
                        <div className="support-ticket__reply">
                          <div className="support-ticket__reply-top">
                            <span className="support-ticket__reply-head">
                              <ShieldCheck size={14} /> Phản hồi từ Hải Premium
                            </span>
                            <button
                              type="button"
                              className={`hp-copy-btn pressable ${copiedId === `reply-${request.id}` ? 'is-copied' : ''}`}
                              onClick={() => handleCopy(`reply-${request.id}`, request.adminReply, 'Đã sao chép nội dung phản hồi.')}
                            >
                              {copiedId === `reply-${request.id}` ? <><Check size={12} /> Đã chép</> : <><Copy size={12} /> Chép</>}
                            </button>
                          </div>
                          <p>{request.adminReply}</p>
                        </div>
                      )}

                      <div className="support-ticket__actions">
                        <button
                          type="button"
                          className="sp-ticket-act"
                          onClick={() => setExpandedId(isExpanded ? null : request.id)}
                        >
                          {isExpanded ? 'Thu gọn' : 'Xem đầy đủ'}
                        </button>
                        <button
                          type="button"
                          className="sp-ticket-act"
                          onClick={() => followUpTicket(request)}
                        >
                          <MessageSquareReply size={13} /> Hỏi tiếp
                        </button>
                        {canClose && (
                          <button
                            type="button"
                            className="sp-ticket-act sp-ticket-act--close"
                            disabled={closingId === request.id}
                            onClick={() => closeTicket(request)}
                          >
                            <Check size={13} /> {closingId === request.id ? 'Đang đóng...' : 'Đánh dấu đã xong'}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : supportRequests.length ? (
              <div className="support-empty">
                <strong>Không tìm thấy yêu cầu phù hợp</strong>
                <p>Thử đổi bộ lọc trạng thái hoặc từ khóa tìm kiếm.</p>
                <button
                  type="button"
                  className="support-refresh-btn pressable"
                  onClick={() => { setTicketFilter('all'); setTicketQuery(''); }}
                >
                  Xóa bộ lọc
                </button>
              </div>
            ) : (
              <div className="support-empty">
                <span className="support-empty__icon"><LifeBuoy size={24} /></span>
                <strong>Chưa có yêu cầu hỗ trợ nào</strong>
                <p>Chọn đơn hàng & chủ đề nhanh bên trái để gửi yêu cầu đầu tiên của bạn.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
