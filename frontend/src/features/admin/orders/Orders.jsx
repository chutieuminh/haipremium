import { ServerPagination } from '../shared/ServerPagination.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';

import { BadgeCheck, Check, CheckCircle2, Copy, FileText, Hourglass, Info, Package, Phone, Plus, ReceiptText, Send, ShoppingBag, Truck, UserRound } from 'lucide-react';
import { api } from "../../../services/api/client";
import { formatCurrency } from "../../catalog/productData";
import { newRequestId } from "../../../shared/utils/requestId";
import { extractApiError } from "../../auth/authValidation";

import { confirmAction } from '../shared/confirmAction';
import { AdminActionMenu, AdminCrudModal, AdminSearchInput, Field } from '../shared/Shared';
import { toVnDateTimeLocal, toVnIsoString } from '../shared/vnDateTime';
import { kpiTilt, STATUS_LABELS_VI, normalizeStatusGroup, getOrderBadgeClass, formatDateParts, summarizeItems } from './orders.helpers.js';
import OrderDetailModal from './OrderDetailModal.jsx';

export function OrdersAdminCrud({ serverMeta,serverLoading,setServerPage,setServerQuery,data = [], reload, notify, packages = [], refreshBase }) {
  const initial = {
    userId: '',
    packageId: packages[0]?.id || '',
    quantity: 1,
    discountAmount: '',
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    note: '',
    orderStatus: 'pending',
    internalNote: '',
  };

  const requestKey = useRef(null);
  const [form, setForm] = useState(initial);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [showComposer, setShowComposer] = useState(false);
  const [customerLookup, setCustomerLookup] = useState('');
  const [customerResults, setCustomerResults] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery,setSearchQuery]=useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [copiedCode, setCopiedCode] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [deliveryOrder, setDeliveryOrder] = useState(null);
  const [deliveryForm, setDeliveryForm] = useState({activatedAt:'',expiresAt:'',warrantyExpiresAt:''});

  useEffect(() => {
    if (!showComposer) return undefined;
    const term = customerLookup.trim();
    if (term.length < 2) {
      setCustomerResults([]);
      return undefined;
    }
    let active = true;
    const timer = setTimeout(() => {
      api.get(`/admin/users?${new URLSearchParams({ q: term, status: 'active', page: '1', limit: '8' })}`, { auth: true })
        .then((p) => { if (active) setCustomerResults(p.data || []); })
        .catch(() => { if (active) setCustomerResults([]); });
    }, 200);
    return () => { active = false; clearTimeout(timer); };
  }, [showComposer, customerLookup]);

  useEffect(() => {
    if (!form.packageId && packages[0]) {
      setForm((current) => ({ ...current, packageId: packages[0].id }));
    }
  }, [packages, form.packageId]);

  const stats = useMemo(() => {
    if(serverMeta?.summary) return serverMeta.summary;
    const summary = {
      all: data.length,
      pending: 0,
      processing: 0,
      completed: 0,
      cancelled: 0,
      totalValue: 0,
      completedRevenue: 0,
    };
    for (const order of data) {
      const group = normalizeStatusGroup(order.orderStatus);
      const amount = Number(order.total || 0);
      summary[group] = (summary[group] || 0) + 1;
      if (group !== 'cancelled') summary.totalValue += amount;
      if (group === 'completed') summary.completedRevenue += amount;
    }
    return summary;
  }, [data,serverMeta]);

  useEffect(()=>{const t=setTimeout(()=>setServerQuery?.(statusFilter,sortBy,searchQuery.trim()),180);return()=>clearTimeout(t);},[statusFilter,sortBy,searchQuery,setServerQuery]);
  const pageRows = data;
  const pageControls = <ServerPagination meta={serverMeta} loading={serverLoading} onPage={setServerPage} />;

  const reset = () => {
    requestKey.current = null;
    setEditing(null);
    setViewing(null);
    setShowComposer(false);
    setCustomerLookup('');
    setCustomerResults([]);
    setForm({ ...initial, packageId: packages[0]?.id || '' });
  };

  const reloadAll = async () => {
    await Promise.all([reload(), refreshBase?.()]);
  };

  const copyCode = async (code) => {
    if (!code) return;
    try {
      await navigator.clipboard?.writeText(code);
      setCopiedCode(code);
      notify('Đã sao chép mã đơn hàng.');
      setTimeout(() => setCopiedCode((current) => (current === code ? '' : current)), 1800);
    } catch {
      notify('Không thể sao chép tự động.', 'error');
    }
  };

  const act = async (path, body, orderId) => {
    setBusyId(orderId || 'busy');
    try {
      const payload = body
        ? await api.put(path, body, { auth: true })
        : await api.post(path, undefined, { auth: true });
      notify(payload.message);
      setViewing(null);
      await reloadAll();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const confirmOrder = (order) => act(`/admin/orders/${order.id}/status`, { orderStatus: 'processing' }, order.id);

  const retryTelegram = async (order) => {
    setBusyId(order.id);
    try {
      const payload = await api.post(`/admin/orders/${order.id}/retry-telegram`, {}, { auth: true });
      notify(payload.message);
      setViewing(payload.data);
      await reloadAll();
    } catch (error) {
      notify(extractApiError(error), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const deliverOrder = (order) => {
    setViewing(null);
    setDeliveryOrder(order);
    const singleItem = order.items?.length === 1 ? order.items[0] : null;
    if (order.orderStatus === 'completed' && singleItem) {
      setDeliveryForm({
        activatedAt: toVnDateTimeLocal(singleItem.activatedAt || order.completedAt),
        expiresAt: toVnDateTimeLocal(singleItem.expiresAt),
        warrantyExpiresAt: toVnDateTimeLocal(singleItem.warrantyExpiresAt),
      });
    } else {
      setDeliveryForm({ activatedAt: '', expiresAt: '', warrantyExpiresAt: '' });
    }
  };
  const submitDelivery = async () => {
    try {
      const isMulti = (deliveryOrder.items?.length || 0) > 1;
      const entries = Object.entries(deliveryForm)
        .filter(([key, value]) => value && (!isMulti || key === 'activatedAt'))
        .map(([key, value]) => [key, toVnIsoString(value)]);
      const body = Object.fromEntries(entries);
      if(deliveryOrder.orderStatus==='completed' && !Object.keys(body).length){notify('Vui lòng nhập mốc cần sửa.','error');return;}
      const payload = deliveryOrder.orderStatus==='completed'
        ? await api.put(`/admin/orders/${deliveryOrder.id}`,{serviceDates:body},{auth:true})
        : await api.post(`/admin/orders/${deliveryOrder.id}/deliver`,body,{auth:true});
      notify(payload.message);
      setDeliveryOrder(null);
      await reloadAll();
    } catch (error) { notify(extractApiError(error),'error'); }
  };

  const remove = async (order) => {
    if (!(await confirmAction(`Hủy đơn ${order.orderCode}? Lịch sử vẫn được giữ lại.`))) return;
    setBusyId(order.id);
    try {
      const payload = await api.delete(`/admin/orders/${order.id}`, { auth: true });
      notify(payload.message);
      setViewing(null);
      await reloadAll();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const create = () => {
    requestKey.current = null;
    setEditing(null);
    setViewing(null);
    setForm({ ...initial, packageId: packages[0]?.id || '' });
    setShowComposer(true);
  };

  const view = (order) => {
    setViewing(order);
    setEditing(null);
    setShowComposer(false);
  };

  const edit = (order) => {
    setEditing(order);
    setViewing(null);
    setShowComposer(false);
    setForm({
      ...initial,
      customerName: order.customerName || '',
      customerEmail: order.customerEmail || '',
      customerPhone: order.customerPhone || '',
      note: order.note || '',
      internalNote: order.internalNote || '',
      orderStatus: normalizeStatusGroup(order.orderStatus),
    });
  };

  const submit = async (event) => {
    event.preventDefault();
    try {
      let payload;
      if (editing) {
        const updateBody = {
          note: form.note ?? '',
          internalNote: form.internalNote ?? '',
          orderStatus: form.orderStatus,
        };
        if (String(form.customerName || '').trim()) updateBody.customerName = String(form.customerName).trim();
        if (String(form.customerEmail || '').trim()) updateBody.customerEmail = String(form.customerEmail).trim();
        if (String(form.customerPhone || '').trim()) updateBody.customerPhone = String(form.customerPhone).trim();
        payload = await api.put(`/admin/orders/${editing.id}`, updateBody, { auth: true });
      } else {
        const createBody = {
          requestId: requestKey.current || (requestKey.current = newRequestId()),
          userId: Number(form.userId),
          packageId: Number(form.packageId),
          quantity: Number(form.quantity || 1),
          orderStatus: form.orderStatus,
          note: form.note ?? '',
          internalNote: form.internalNote ?? '',
        };
        if (String(form.discountAmount ?? '').trim() !== '') {
          createBody.discountAmount = Number(form.discountAmount);
        }
        if (String(form.customerName || '').trim()) createBody.customerName = String(form.customerName).trim();
        if (String(form.customerEmail || '').trim()) createBody.customerEmail = String(form.customerEmail).trim();
        if (String(form.customerPhone || '').trim()) createBody.customerPhone = String(form.customerPhone).trim();
        payload = await api.post('/admin/orders', createBody, { auth: true });
      }
      notify(payload.message);
      reset();
      await reloadAll();
    } catch (error) {
      notify(extractApiError(error), 'error');
    }
  };

  const allowedStatuses = editing
    ? ['completed', 'cancelled', 'refunded'].includes(editing.orderStatus)
      ? [editing.orderStatus === 'refunded' ? 'cancelled' : editing.orderStatus]
      : ['pending', 'pending_payment', 'payment_review'].includes(editing.orderStatus)
        ? ['pending', 'processing', 'cancelled']
        : ['processing', 'cancelled']
    : ['pending', 'processing'];

  const selectedPkg = useMemo(
    () => packages.find((item) => String(item.id) === String(form.packageId)) || packages[0],
    [packages, form.packageId],
  );
  const previewUnitPrice = Number(selectedPkg?.salePrice || selectedPkg?.price || 0);
  const previewQty = Math.max(1, Number(form.quantity || 1));
  const previewSubtotal = previewUnitPrice * previewQty;
  const previewDiscount = Math.max(0, Number(form.discountAmount || 0));
  const previewTotal = Math.max(0, previewSubtotal - previewDiscount);

  const selectCustomer = (customer) => {
    requestKey.current = null;
    setForm((current) => ({
      ...current,
      userId: String(customer.id),
      customerName: customer.fullName || current.customerName,
      customerEmail: customer.email || current.customerEmail,
      customerPhone: customer.phone || current.customerPhone,
    }));
    setCustomerLookup(`${customer.fullName} (#${customer.id})`);
    setCustomerResults([]);
  };

  const formFields = (
    <div className="ao-form-stack">
      {editing ? (
        <div className="ao-edit-summary">
          <div className="ao-edit-summary__left">
            <small>Mã đơn hàng</small>
            <code title={editing.orderCode}>{editing.orderCode}</code>
          </div>
          <div className="ao-edit-summary__right">
            <span className={getOrderBadgeClass(editing.orderStatus)}>
              {editing.statusLabel || STATUS_LABELS_VI[normalizeStatusGroup(editing.orderStatus)]}
            </span>
            <strong>{formatCurrency(editing.total)}</strong>
          </div>
        </div>
      ) : (
        <section className="ao-form-section">
          <div className="ao-form-section__head">
            <Package size={15} />
            <h3>Thông tin gói &amp; đặt đơn</h3>
          </div>
          <div className="ao-form-grid">
            <Field label="Tìm nhanh khách hàng" className="ao-field--wide">
              <input
                type="search"
                value={customerLookup}
                onChange={(e) => setCustomerLookup(e.target.value)}
                placeholder="Nhập tên, email hoặc SĐT để chọn khách..."
              />
              {customerResults.length > 0 && (
                <div className="hp-customer-picks">
                  {customerResults.map((c) => (
                    <button key={c.id} type="button" onClick={() => selectCustomer(c)}>
                      #{c.id} · {c.fullName} ({c.email})
                    </button>
                  ))}
                </div>
              )}
            </Field>
            <Field label="ID khách hàng">
              <input
                required
                type="number"
                min="1"
                step="1"
                value={form.userId}
                onChange={(e) => {
                  requestKey.current = null;
                  setForm({ ...form, userId: e.target.value });
                }}
                placeholder="VD: 12"
              />
            </Field>
            <Field label="Số lượng">
              <input
                type="number"
                min="1"
                max="99"
                step="1"
                value={form.quantity}
                onChange={(e) => {
                  requestKey.current = null;
                  setForm({ ...form, quantity: e.target.value });
                }}
              />
            </Field>
            <Field label="Gói sản phẩm" className="ao-field--wide">
              <select
                value={form.packageId}
                onChange={(e) => {
                  requestKey.current = null;
                  setForm({ ...form, packageId: e.target.value });
                }}
              >
                {packages.map((item) => {
                  const unit = Number(item.salePrice || item.price || 0);
                  return (
                    <option key={item.id} value={item.id}>
                      {item.product?.name} — {item.name}{unit > 0 ? ` (${formatCurrency(unit)})` : ''}
                    </option>
                  );
                })}
              </select>
            </Field>
            <Field label="Giảm giá thủ công (VNĐ)" className="ao-field--wide">
              <input
                type="number"
                min="0"
                step="1000"
                value={form.discountAmount}
                placeholder="0"
                onChange={(e) => {
                  requestKey.current = null;
                  setForm({ ...form, discountAmount: e.target.value });
                }}
              />
            </Field>
          </div>
          {selectedPkg && previewUnitPrice > 0 && (
            <div className="ao-order-preview">
              <span>
                Tạm tính ({previewQty} × {formatCurrency(previewUnitPrice)}{previewDiscount > 0 ? ` - ${formatCurrency(previewDiscount)}` : ''})
              </span>
              <strong>{formatCurrency(previewTotal)}</strong>
            </div>
          )}
        </section>
      )}

      <section className="ao-form-section">
        <div className="ao-form-section__head">
          <UserRound size={15} />
          <h3>Khách hàng &amp; trạng thái</h3>
        </div>
        <div className="ao-form-grid">
          <Field label="Tên khách hàng">
            <input
              value={form.customerName}
              placeholder="Họ và tên khách hàng"
              onChange={(e) => setForm({ ...form, customerName: e.target.value })}
            />
          </Field>
          <Field label="Điện thoại">
            <input
              value={form.customerPhone}
              placeholder="Số điện thoại liên hệ"
              onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
            />
          </Field>
          <Field label="Email">
            <input
              type="email"
              value={form.customerEmail}
              placeholder="email@example.com"
              onChange={(e) => setForm({ ...form, customerEmail: e.target.value })}
            />
          </Field>
          <Field label="Trạng thái đơn">
            <select
              value={form.orderStatus}
              onChange={(e) => setForm({ ...form, orderStatus: e.target.value })}
            >
              {allowedStatuses.map((value) => (
                <option key={value} value={value}>
                  {STATUS_LABELS_VI[value] || value}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </section>

      <section className="ao-form-section">
        <div className="ao-form-section__head">
          <FileText size={15} />
          <h3>Ghi chú xử lý</h3>
        </div>
        <div className="ao-form-grid">
          <Field label="Ghi chú khách hàng">
            <textarea
              rows={3}
              value={form.note}
              placeholder="Ghi chú từ khách hàng (nếu có)..."
              onChange={(e) => setForm({ ...form, note: e.target.value })}
            />
          </Field>
          <Field label="Ghi chú nội bộ (chỉ Admin thấy)">
            <textarea
              rows={3}
              value={form.internalNote}
              placeholder="Thông tin đối soát, tài khoản cấp phát..."
              onChange={(e) => setForm({ ...form, internalNote: e.target.value })}
            />
          </Field>
        </div>
      </section>
    </div>
  );

  const kpiCards = [
    {
      key: 'all',
      icon: ReceiptText,
      tone: 'brand',
      label: 'Tổng đơn hàng',
      value: stats.all,
      sub: `Tổng giá trị ${formatCurrency(stats.totalValue)}`,
    },
    {
      key: 'pending',
      icon: Hourglass,
      tone: 'amber',
      label: 'Chờ xác nhận',
      value: stats.pending,
      sub: stats.pending > 0 ? 'Cần duyệt ngay' : 'Đã duyệt hết',
    },
    {
      key: 'processing',
      icon: Truck,
      tone: 'sky',
      label: 'Đang xử lý',
      value: stats.processing,
      sub: stats.processing > 0 ? 'Chờ bàn giao tài khoản' : 'Không tồn đọng',
    },
    {
      key: 'completed',
      icon: BadgeCheck,
      tone: 'emerald',
      label: 'Đã hoàn thành',
      value: stats.completed,
      sub: `Thu về ${formatCurrency(stats.completedRevenue)}`,
    },
  ];

  const filterTabs = [
    ['all', 'Tất cả', stats.all],
    ['pending', 'Chờ xác nhận', stats.pending],
    ['processing', 'Đang xử lý', stats.processing],
    ['completed', 'Hoàn thành', stats.completed],
    ['cancelled', 'Đã hủy', stats.cancelled],
  ];

  return (
    <>
      <div className="admin-orders-workspace ao-workspace">
        <div className="ao-kpi-grid">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            const active = statusFilter === card.key;
            return (
              <article
                key={card.key}
                className={`ao-kpi-card ao-kpi-card--${card.tone} tactile-3d is-resting ${active ? 'is-selected' : ''}`}
                role="button"
                tabIndex={0}
                onClick={() => setStatusFilter(card.key)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setStatusFilter(card.key);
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
              <h2>Danh sách đơn hàng</h2>
              <p>Nhấn vào bất kỳ đơn hàng nào để xem chi tiết, hoặc duyệt / bàn giao nhanh ở cột thao tác.</p>
            </div>
            <button className="button button--primary pressable" type="button" onClick={create}>
              <Plus size={16} /> Tạo đơn mới
            </button>
          </div>

          <div className="ao-toolbar ap-toolbar">
            <div className="sp-filter-pills" role="tablist" aria-label="Lọc trạng thái đơn hàng">
              {filterTabs.map(([key, label, count]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === key}
                  className={statusFilter === key ? 'is-active' : ''}
                  onClick={() => setStatusFilter(key)}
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
                placeholder="Tìm mã đơn, tên, email, SĐT..."
                ariaLabel="Tìm đơn hàng"
              />
              <label className="ao-sort-select">
                <span>Sắp xếp</span>
                <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Sắp xếp đơn hàng">
                  <option value="newest">Mới nhất trước</option>
                  <option value="oldest">Cũ nhất trước</option>
                  <option value="highest">Giá trị cao nhất</option>
                  <option value="lowest">Giá trị thấp nhất</option>
                </select>
              </label>
            </div>
          </div>

          {pageRows.length === 0 ? (
            <div className="admin-empty-box">
              <ShoppingBag size={26} />
              <strong>Không tìm thấy đơn hàng phù hợp</strong>
              <span>Thử chọn bộ lọc trạng thái khác hoặc tạo đơn thủ công mới.</span>
            </div>
          ) : (
            <div className="ao-table-wrap">
              <div className="ao-table-head">
                <span>Mã đơn &amp; sản phẩm</span>
                <span>Khách hàng</span>
                <span>Thanh toán</span>
                <span>Trạng thái</span>
                <span>Thời gian</span>
                <span>Thao tác</span>
              </div>

              <div className="ao-rows">
                {pageRows.map((order) => {
                  const group = normalizeStatusGroup(order.orderStatus);
                  const dateParts = formatDateParts(order.createdAt);
                  const isBusy = busyId === order.id;

                  return (
                    <article
                      key={order.id}
                      className={`ao-row ao-row--${group}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => view(order)}
                      onKeyDown={(event) => {
                        if (event.target !== event.currentTarget) return;
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          view(order);
                        }
                      }}
                    >
                      <div className="ao-cell-order">
                        <div className="ao-code-line">
                          <span className="ao-code-text" title={order.orderCode}>
                            {order.orderCode}
                          </span>
                          <button
                            type="button"
                            className={`ao-copy-icon ${copiedCode === order.orderCode ? 'is-copied' : ''}`}
                            title="Sao chép mã đơn"
                            aria-label={`Sao chép mã đơn ${order.orderCode}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              copyCode(order.orderCode);
                            }}
                          >
                            {copiedCode === order.orderCode ? <Check size={13} /> : <Copy size={13} />}
                          </button>
                        </div>
                        <span className="ao-item-summary" title={summarizeItems(order.items)}>
                          <Package size={12} />
                          <span>{summarizeItems(order.items)}</span>
                        </span>
                      </div>

                      <div className="ao-cell-customer">
                        <div className="ao-customer-copy">
                          <strong title={order.customerName}>{order.customerName || 'Khách hàng'}</strong>
                          <small title={order.customerEmail}>{order.customerEmail || '-'}</small>
                          {order.customerPhone && (
                            <span className="ao-customer-phone">
                              <Phone size={11} /> {order.customerPhone}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="ao-cell-amount">
                        <strong>{formatCurrency(order.total)}</strong>
                        {Number(order.discountAmount || 0) > 0 && (
                          <small className="ao-discount-tag">-{formatCurrency(order.discountAmount)}</small>
                        )}
                      </div>

                      <div className="ao-cell-status">
                        <span className={getOrderBadgeClass(order.orderStatus)}>
                          {order.statusLabel || STATUS_LABELS_VI[group]}
                        </span>
                      </div>

                      <div className="ao-cell-time">
                        <strong>{dateParts.date}</strong>
                        <small>{dateParts.time}</small>
                      </div>

                      <div className="ao-cell-actions" onClick={(event) => event.stopPropagation()}>
                        {group === 'pending' && (
                          <button
                            type="button"
                            className="ao-quick-btn ao-quick-btn--confirm pressable"
                            disabled={isBusy}
                            onClick={() => confirmOrder(order)}
                          >
                            <CheckCircle2 size={14} /> Xác nhận
                          </button>
                        )}
                        {group === 'processing' && (
                          <button
                            type="button"
                            className="ao-quick-btn ao-quick-btn--deliver pressable"
                            disabled={isBusy}
                            onClick={() => deliverOrder(order)}
                          >
                            <Send size={14} /> Bàn giao
                          </button>
                        )}

                        <AdminActionMenu
                          items={[
                            { label: 'Xem thông tin', icon: Info, onClick: () => view(order) },
                            { label: 'Sửa', onClick: () => edit(order) },
                            group === 'pending' && { label: 'Xác nhận đơn', icon: CheckCircle2, onClick: () => confirmOrder(order) },
                            group === 'processing' && { label: 'Xác nhận bàn giao', icon: Send, primary: true, onClick: () => deliverOrder(order) },
                            !['completed', 'cancelled'].includes(group) && { label: 'Hủy đơn', danger: true, onClick: () => remove(order) },
                          ]}
                        />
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

      {deliveryOrder && (
        <AdminCrudModal
          title={deliveryOrder.orderStatus === 'completed' ? 'Cập nhật thời hạn' : 'Xác nhận bàn giao'}
          description={deliveryOrder.orderStatus === 'completed'
            ? 'Chỉ sửa mốc cần thay đổi. Các mốc theo giờ Việt Nam.'
            : ((deliveryOrder.items?.length || 0) > 1
              ? 'Đơn nhiều gói chỉ chọn giờ kích hoạt chung; hạn từng gói sẽ tự tính. Theo giờ Việt Nam.'
              : 'Bỏ trống để hệ thống tự tính theo gói và cộng dồn khi gia hạn. Các mốc theo giờ Việt Nam.')}
          submitLabel={deliveryOrder.orderStatus === 'completed' ? 'Lưu thời hạn' : 'Hoàn thành bàn giao'}
          onClose={() => setDeliveryOrder(null)}
          onSubmit={submitDelivery}
        >
          {((deliveryOrder.items?.length || 0) > 1
            ? [['activatedAt', 'Giờ kích hoạt (tuỳ chọn)']]
            : [
              ['activatedAt', 'Giờ kích hoạt (tuỳ chọn)'],
              ['expiresAt', 'Hạn sử dụng thực tế (tuỳ chọn)'],
              ['warrantyExpiresAt', 'Hạn bảo hành (tuỳ chọn)'],
            ]).map(([key, label]) => (
              <Field key={key} label={label}>
                <input
                  type="datetime-local"
                  value={deliveryForm[key]}
                  onChange={(e) => setDeliveryForm((f) => ({ ...f, [key]: e.target.value }))}
                />
              </Field>
            ))}
        </AdminCrudModal>
      )}

      {viewing && (
        <OrderDetailModal
          order={viewing}
          busy={busyId === viewing.id}
          onClose={() => setViewing(null)}
          onEdit={edit}
          onConfirm={confirmOrder}
          onDeliver={deliverOrder}
          onRetryTelegram={retryTelegram}
          onCancel={remove}
          onCopy={copyCode}
          copiedCode={copiedCode}
        />
      )}

      {showComposer && (
        <AdminCrudModal
          title="Tạo đơn hàng mới"
          description="Tạo đơn thủ công cho khách hàng và tự động tính tổng tiền theo gói."
          submitLabel="Tạo đơn hàng"
          className="ao-order-crud-modal"
          onClose={reset}
          onSubmit={submit}
        >
          {formFields}
        </AdminCrudModal>
      )}

      {editing && (
        <AdminCrudModal
          title="Chỉnh sửa đơn hàng"
          description="Cập nhật thông tin liên hệ, trạng thái và ghi chú đối soát."
          submitLabel="Lưu thay đổi"
          className="ao-order-crud-modal"
          onClose={reset}
          onSubmit={submit}
        >
          {formFields}
        </AdminCrudModal>
      )}
    </>
  );
}
