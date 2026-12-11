import { ServerPagination } from '../shared/ServerPagination.jsx';
import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Clock3,
  Image,
  MessageSquareReply,
  MessageSquareText,
  ShoppingBag,
  UserRound,
} from 'lucide-react';

import { api } from "../../../services/api/client";
import { extractApiError } from "../../auth/authValidation";
import { SupportImages } from "../../support/components/SupportImages";
import { createMicroTiltHandlers } from "../../../shared/utils/tactile3d";

import { AdminCrudModal, AdminSearchInput, Field } from '../shared/Shared';

const kpiTilt = createMicroTiltHandlers(2.4);

const QUICK_REPLIES = [
  [
    'Đã bảo hành 1-1',
    'Hải Premium đã kiểm tra và hoàn tất bảo hành/cấp lại thông tin tài khoản mới cho bạn. Bạn vui lòng kiểm tra lại và liên hệ shop nếu cần hỗ trợ thêm nhé!',
    'resolved',
  ],
  [
    'Hướng dẫn kích hoạt',
    'Bạn vui lòng đăng xuất hoàn toàn, xóa bộ nhớ đệm trình duyệt rồi đăng nhập lại theo hướng dẫn kèm đơn hàng. Nếu vẫn gặp lỗi, hãy nhắn trực tiếp qua Zalo để kỹ thuật hỗ trợ ngay.',
    'resolved',
  ],
  [
    'Cần thêm thông tin',
    'Shop đã tiếp nhận yêu cầu của bạn. Để xử lý nhanh nhất, bạn vui lòng cung cấp thêm email đăng nhập hoặc ảnh chụp màn hình lỗi qua Zalo hỗ trợ giúp shop nhé.',
    'in_progress',
  ],
];

function getSupportStatusMeta(status) {
  const normalized = String(status || '').toLowerCase();
  if (normalized === 'resolved' || normalized === 'completed') {
    return { group: 'resolved', label: 'Đã giải quyết', badgeClass: 'status-badge--completed' };
  }
  if (normalized === 'closed') {
    return { group: 'closed', label: 'Đã đóng', badgeClass: 'status-badge--cancelled' };
  }
  if (normalized === 'in_progress' || normalized === 'processing') {
    return { group: 'open', label: 'Đang xử lý', badgeClass: 'status-badge--processing' };
  }
  return { group: 'open', label: 'Chờ xử lý', badgeClass: 'status-badge--pending' };
}

function formatTicketTime(value) {
  if (!value) return { date: '-', time: '' };
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return { date: '-', time: '' };
  return {
    date: d.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' }),
    time: d.toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' }),
  };
}

export function SupportAdmin({ serverMeta,serverLoading,setServerPage,setServerQuery,data = [], reload, notify }) {
  const [selected, setSelected] = useState(null);
  const [reply, setReply] = useState('');
  const [replyStatus, setReplyStatus] = useState('resolved');
  const [filter, setFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('pending_first');

  const counts = useMemo(() => {
    if(serverMeta?.summary) return serverMeta.summary;
    const result = { all: data.length, open: 0, resolved: 0, closed: 0, withImages: 0 };
    for (const item of data) {
      const meta = getSupportStatusMeta(item.status);
      result[meta.group] = (result[meta.group] || 0) + 1;
      if (Array.isArray(item.attachments) && item.attachments.length > 0) result.withImages += 1;
    }
    return result;
  }, [data,serverMeta]);

  useEffect(() => {
    const t = setTimeout(() => setServerQuery?.(filter, sortBy, searchQuery.trim()), 180);
    return () => clearTimeout(t);
  }, [filter, sortBy, searchQuery, setServerQuery]);
  const pageRows = data;
  const pageControls = <ServerPagination meta={serverMeta} loading={serverLoading} onPage={setServerPage} />;

  const openTicket = (item) => {
    setSelected(item);
    setReply(item.adminReply || '');
    const current = String(item.status || 'open').toLowerCase();
    setReplyStatus(current === 'open' ? 'resolved' : current);
  };

  const resolve = async (event) => {
    event.preventDefault();
    if (!selected) return;
    const trimmed = reply.trim();
    if (replyStatus === 'resolved' && !trimmed) {
      notify('Vui lòng nhập nội dung phản hồi cho khách hàng.', 'error');
      return;
    }
    try {
      const payload = await api.put(
        `/admin/support-requests/${selected.id}`,
        { status: replyStatus, adminReply: trimmed || null },
        { auth: true },
      );
      notify(payload.message);
      setSelected(null);
      await reload();
    } catch (error) {
      notify(extractApiError(error), 'error');
    }
  };

  const kpiCards = [
    {
      key: 'all',
      icon: MessageSquareText,
      tone: 'brand',
      label: 'Tổng yêu cầu',
      value: counts.all,
      sub: `${counts.withImages} phiếu có ảnh đính kèm`,
    },
    {
      key: 'open',
      icon: Clock3,
      tone: 'amber',
      label: 'Chờ xử lý',
      value: counts.open,
      sub: counts.open > 0 ? 'Cần phản hồi cho khách' : 'Đã phản hồi hết',
    },
    {
      key: 'resolved',
      icon: CheckCircle2,
      tone: 'emerald',
      label: 'Đã giải quyết',
      value: counts.resolved,
      sub: 'Đã gửi phản hồi hoàn tất',
    },
    {
      key: 'closed',
      icon: Archive,
      tone: 'sky',
      label: 'Đã đóng',
      value: counts.closed,
      sub: 'Phiếu đã kết thúc',
    },
  ];

  const filters = [
    ['all', 'Tất cả', counts.all],
    ['open', 'Chờ xử lý', counts.open],
    ['resolved', 'Đã giải quyết', counts.resolved],
    ['closed', 'Đã đóng', counts.closed],
  ];

  const selectedMeta = selected ? getSupportStatusMeta(selected.status) : null;

  return (
    <>
      <div className="ap-workspace">
        <div className="ao-kpi-grid">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            const isSelected = filter === card.key;
            return (
              <article
                key={card.key}
                className={`ao-kpi-card ao-kpi-card--${card.tone} tactile-3d is-resting ${isSelected ? 'is-selected' : ''}`}
                role="button"
                tabIndex={0}
                onClick={() => setFilter(card.key)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setFilter(card.key);
                  }
                }}
                {...kpiTilt}
              >
                <span className="ao-kpi-card__icon"><Icon size={20} /></span>
                <div className="ao-kpi-card__body">
                  <small>{card.label}</small>
                  <strong>{card.value}</strong>
                  <span>{card.sub}</span>
                </div>
              </article>
            );
          })}
        </div>

        <section className="admin-panel ao-panel">
          <div className="admin-panel__head ao-panel__head">
            <div>
              <h2>Danh sách yêu cầu hỗ trợ</h2>
              <p>Nhấn vào bất kỳ phiếu nào để xem nội dung, ảnh đính kèm và phản hồi trực tiếp cho khách hàng.</p>
            </div>
          </div>

          <div className="ao-toolbar ap-toolbar">
            <div className="sp-filter-pills" role="tablist" aria-label="Lọc trạng thái hỗ trợ">
              {filters.map(([key, label, count]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={filter === key}
                  className={filter === key ? 'is-active' : ''}
                  onClick={() => setFilter(key)}
                >
                  {label}
                  <span>{count}</span>
                </button>
              ))}
            </div>

            <div className="ap-toolbar__right">
              <AdminSearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Tìm tiêu đề, khách, mã đơn..."
                ariaLabel="Tìm yêu cầu hỗ trợ"
              />
              <label className="ao-sort-select">
                <span>Sắp xếp</span>
                <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Sắp xếp yêu cầu hỗ trợ">
                  <option value="pending_first">Ưu tiên chờ xử lý</option>
                  <option value="newest">Mới nhất trước</option>
                  <option value="oldest">Cũ nhất trước</option>
                </select>
              </label>
            </div>
          </div>

          {pageRows.length === 0 ? (
            <div className="admin-empty-box">
              <CheckCircle2 size={26} />
              <strong>Không có yêu cầu nào trong mục này</strong>
              <span>Các phiếu hỗ trợ mới từ khách hàng sẽ xuất hiện tại đây.</span>
            </div>
          ) : (
            <div className="ap-table-wrap ap-table-wrap--standalone">
              <div className="ap-table-head">
                <span>Phiếu &amp; nội dung</span>
                <span>Khách hàng &amp; đơn hàng</span>
                <span>Trạng thái</span>
                <span>Thao tác</span>
              </div>
              <div className="ap-rows">
                {pageRows.map((item) => {
                  const statusMeta = getSupportStatusMeta(item.status);
                  const isOpen = statusMeta.group === 'open';
                  const attachmentCount = Array.isArray(item.attachments) ? item.attachments.length : 0;
                  const timeParts = formatTicketTime(item.createdAt);

                  return (
                    <article
                      key={item.id}
                      className={`ap-row ${isOpen ? 'ao-row--pending' : ''}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => openTicket(item)}
                      onKeyDown={(event) => {
                        if (event.target !== event.currentTarget) return;
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          openTicket(item);
                        }
                      }}
                    >
                      <div className="apk-cell-name">
                        <div className="ap-cell-product__title">
                          <span className="admin-ticket-code">#SR-{item.id}</span>
                          <strong title={item.subject}>{item.subject}</strong>
                          {attachmentCount > 0 && (
                            <span className="asr-img-badge">
                              <Image size={11} /> {attachmentCount} ảnh
                            </span>
                          )}
                        </div>
                        <small title={item.message}>{item.message || 'Không có mô tả thêm'}</small>
                      </div>

                      <div className="ap-cell-price">
                        <div className="au-inline-meta au-inline-meta--strong">
                          <UserRound size={12} /> <span>{item.user?.fullName || 'Khách hàng'}</span>
                          {item.user?.email && <small>· {item.user.email}</small>}
                        </div>
                        <small className="au-inline-meta">
                          <ShoppingBag size={11} />
                          <span>
                            {item.order?.orderCode || 'Không gắn đơn'} · {timeParts.date} {timeParts.time}
                          </span>
                        </small>
                      </div>

                      <div className="ap-cell-status">
                        <span className={`status-badge ${statusMeta.badgeClass}`}>
                          {statusMeta.label}
                        </span>
                      </div>

                      <div className="ap-cell-actions" onClick={(event) => event.stopPropagation()}>
                        <button
                          type="button"
                          className={`ao-quick-btn ${isOpen ? 'ao-quick-btn--confirm' : 'ao-quick-btn--view'} pressable`}
                          onClick={() => openTicket(item)}
                        >
                          <MessageSquareReply size={13} />
                          {isOpen ? 'Phản hồi' : 'Cập nhật'}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        {pageControls}
        </section>
      </div>

      {selected && (
        <AdminCrudModal
          title="Chi tiết & phản hồi hỗ trợ"
          description={`#SR-${selected.id} · ${selected.subject}`}
          submitLabel={selectedMeta?.group === 'open' ? 'Gửi phản hồi & hoàn tất' : 'Cập nhật phản hồi'}
          className="ao-order-crud-modal ap-crud-modal"
          onClose={() => setSelected(null)}
          onSubmit={resolve}
        >
          <div className="ap-modal-content">
            <div className="ao-edit-summary">
              <div className="ao-edit-summary__left">
                <small>Khách hàng &amp; đơn liên quan</small>
                <div className="asr-modal-meta">
                  <strong>{selected.user?.fullName || 'Khách hàng'}</strong>
                  {selected.user?.email && <><span>·</span><span>{selected.user.email}</span></>}
                  <span>·</span>
                  <code>{selected.order?.orderCode || 'Không gắn đơn'}</code>
                  {selected.createdAt && (
                    <>
                      <span>·</span>
                      <span>{new Date(selected.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</span>
                    </>
                  )}
                </div>
              </div>
              {selectedMeta && (
                <span className={`status-badge ${selectedMeta.badgeClass}`}>
                  {selectedMeta.label}
                </span>
              )}
            </div>

            {selected.order?.items?.length>0&&<div className="ao-detail-card hp-admin-extension">
                <strong>Kiểm tra bảo hành tại thời điểm gửi yêu cầu</strong>
                {selected.order.items.map(item=>{const end=item.warrantyExpiresAt?new Date(item.warrantyExpiresAt):null;const at=new Date(selected.createdAt);const status=selected.order.orderStatus!=='completed'?'Chưa bàn giao':item.warrantyModeSnapshot==='none'?'Không bảo hành':!end?'Chưa xác nhận hạn bảo hành':at<end?'Còn bảo hành':'Hết bảo hành';return <div key={item.id} className="hp-admin-line"><span>{item.packageName}</span><strong>{status}</strong></div>;})}
            </div>}
            <div className="asr-message-box">
              <small>Nội dung khách gửi</small>
              <p>{selected.message}</p>
              <SupportImages requestId={selected.id} attachments={selected.attachments} />
            </div>

            <div className="asr-templates">
              <small>Mẫu trả lời nhanh</small>
              <div className="ap-chip-row">
                {QUICK_REPLIES.map(([label, text, suggestedStatus]) => (
                  <button
                    key={label}
                    type="button"
                    className="ap-chip-btn"
                    onClick={() => {
                      setReply(text);
                      if (suggestedStatus) setReplyStatus(suggestedStatus);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <Field label="Trạng thái phiếu">
              <select value={replyStatus} onChange={(e) => setReplyStatus(e.target.value)}>
                <option value="open">Chờ xử lý</option>
                <option value="in_progress">Đang xử lý</option>
                <option value="resolved">Đã giải quyết</option>
                <option value="closed">Đã đóng</option>
              </select>
            </Field>

            <Field label="Nội dung phản hồi gửi khách hàng">
              <textarea
                required={replyStatus === 'resolved'}
                maxLength={10000}
                rows={4}
                value={reply}
                placeholder="Nhập hướng dẫn hoặc thông tin bảo hành gửi tới khách hàng..."
                onChange={(event) => setReply(event.target.value)}
              />
            </Field>
          </div>
        </AdminCrudModal>
      )}
    </>
  );
}
