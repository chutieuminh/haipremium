import { ServerPagination } from '../shared/ServerPagination.jsx';
import { useEffect, useMemo, useState } from 'react';

import { Check, Copy } from 'lucide-react';
import { api } from "../../../services/api/client";
import { formatCurrency } from "../../catalog/productData";
import { extractApiError } from "../../auth/authValidation";

import { AdminActionMenu, AdminCrudModal, AdminSearchInput, Field } from '../shared/Shared';
import { couponStatus, formatCouponRange, formatDiscountValue, getCouponBadgeClass } from './coupons.helpers.js';
import CouponDetailModal from './CouponDetailModal.jsx';

export function CouponsAdmin({ serverMeta,serverLoading,setServerPage,setServerQuery,data = [], reload, notify }) {
  const initial = {
    code: '',
    description: '',
    discountType: 'PERCENTAGE',
    discountValue: 10,
    minimumOrderValue: 0,
    maximumDiscount: 100000,
    usageLimit: 100,
    usageLimitPerUser: 1,
    startDate: '',
    endDate: '',
    isActive: true,
  };

  const [form, setForm] = useState(initial);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [copiedCode, setCopiedCode] = useState('');
  const [busyId, setBusyId] = useState(null);

  const stats = useMemo(() => {
    if(serverMeta?.summary) return serverMeta.summary;
    let active = 0;
    let inactive = 0;
    let percentage = 0;
    let fixed = 0;
    for (const item of data) {
      if (couponStatus(item).key === 'active') active += 1;
      else inactive += 1;
      if (item.discountType === 'PERCENTAGE') percentage += 1;
      else fixed += 1;
    }
    return { total: data.length, active, inactive, percentage, fixed };
  }, [data,serverMeta]);

  useEffect(() => {
    const t = setTimeout(() => setServerQuery?.(statusFilter, sortBy, searchQuery.trim()), 180);
    return () => clearTimeout(t);
  }, [statusFilter, sortBy, searchQuery, setServerQuery]);
  const pageRows = data;
  const pageControls = <ServerPagination meta={serverMeta} loading={serverLoading} onPage={setServerPage} />;

  const reset = () => {
    setEditing(null);
    setViewing(null);
    setFormOpen(false);
    setForm(initial);
  };

  const create = () => {
    setEditing(null);
    setViewing(null);
    setForm(initial);
    setFormOpen(true);
  };

  const view = (item) => {
    setViewing(item);
    setEditing(null);
    setFormOpen(false);
  };

  const edit = (item) => {
    setEditing(item);
    setViewing(null);
    setFormOpen(true);
    setForm({
      code: item.code || '',
      description: item.description || '',
      discountType: item.discountType || 'PERCENTAGE',
      discountValue: item.discountValue ?? 0,
      minimumOrderValue: item.minimumOrderValue ?? 0,
      maximumDiscount: item.maximumDiscount ?? '',
      usageLimit: item.usageLimit ?? '',
      usageLimitPerUser: item.usageLimitPerUser || 1,
      startDate: item.startDate ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(item.startDate)) : '',
      endDate: item.endDate ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(item.endDate)) : '',
      isActive: item.isActive !== false,
    });
  };

  const copyCode = async (code) => {
    if (!code) return;
    try {
      await navigator.clipboard?.writeText(code);
      setCopiedCode(code);
      notify(`Đã sao chép mã ${code}.`);
      setTimeout(() => setCopiedCode((current) => (current === code ? '' : current)), 1800);
    } catch {
      notify('Không thể sao chép tự động.', 'error');
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    try {
      const payloadBody = {
        ...form,
        code: String(form.code || '').trim().toUpperCase(),
        description: String(form.description || '').trim(),
        discountValue: Number(form.discountValue || 0),
        minimumOrderValue: Number(form.minimumOrderValue || 0),
        maximumDiscount: form.discountType === 'FIXED_AMOUNT' || String(form.maximumDiscount ?? '').trim() === ''
          ? null
          : Number(form.maximumDiscount),
        usageLimit: String(form.usageLimit ?? '').trim() === '' ? null : Number(form.usageLimit),
        usageLimitPerUser: Number(form.usageLimitPerUser || 1),
        startDate: form.startDate || null,
        endDate: form.endDate || null,
      };
      const payload = editing
        ? await api.put(`/admin/coupons/${editing.id}`, payloadBody, { auth: true })
        : await api.post('/admin/coupons', payloadBody, { auth: true });
      notify(payload.message);
      reset();
      await reload();
    } catch (error) {
      notify(extractApiError(error), 'error');
    }
  };

  const toggle = async (item) => {
    setBusyId(item.id);
    try {
      const nextActive = !item.isActive;
      const payload = await api.put(`/admin/coupons/${item.id}`, { isActive: nextActive }, { auth: true });
      notify(payload.message);
      setViewing((current) => (current?.id === item.id ? { ...current, isActive: nextActive } : current));
      await reload();
    } catch (error) {
      notify(extractApiError(error), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const kpiCards = [
    {
      key: 'all',
      tone: 'brand',
      label: 'Tổng mã giảm giá',
      value: stats.total,
      sub: 'Tất cả mã giảm giá trong hệ thống',
    },
    {
      key: 'active',
      tone: 'emerald',
      label: 'Đang hoạt động',
      value: stats.active,
      sub: 'Khách hàng có thể áp dụng',
    },
    {
      key: 'inactive',
      tone: 'amber',
      label: 'Đã tắt / Hết hạn',
      value: stats.inactive,
      sub: stats.inactive > 0 ? 'Không áp dụng thanh toán' : 'Tất cả đang khả dụng',
    },
    {
      key: 'percentage',
      tone: 'sky',
      label: 'Mã giảm theo %',
      value: stats.percentage,
      sub: `${stats.fixed} mã giảm số tiền cố định`,
    },
  ];

  const filterTabs = [
    ['all', 'Tất cả', stats.total],
    ['active', 'Đang bật', stats.active],
    ['inactive', 'Đã tắt / Hết hạn', stats.inactive],
    ['percentage', 'Giảm %', stats.percentage],
  ];

  return (
    <>
      <div className="ap-workspace">
        <div className="ao-kpi-grid">
          {kpiCards.map((card) => {
            const selected = statusFilter === card.key;
            return (
              <article
                key={card.key}
                className={`ao-kpi-card ao-kpi-card--${card.tone} ${selected ? 'is-selected' : ''}`}
                role="button"
                tabIndex={0}
                onClick={() => setStatusFilter(card.key)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setStatusFilter(card.key);
                  }
                }}
              >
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
              <h2>Danh sách mã giảm giá</h2>
              <p>Nhấn vào bất kỳ mã nào để xem chi tiết điều kiện, sao chép mã hoặc bật/tắt nhanh.</p>
            </div>
            <button className="button button--primary pressable" type="button" onClick={create}>
              Tạo mã mới
            </button>
          </div>

          <div className="ao-toolbar ap-toolbar">
            <div className="sp-filter-pills" role="tablist" aria-label="Lọc trạng thái mã giảm giá">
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
                placeholder="Tìm mã giảm giá, mô tả..."
                ariaLabel="Tìm mã giảm giá"
              />
              <label className="ao-sort-select">
                <span>Sắp xếp</span>
                <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Sắp xếp mã giảm giá">
                  <option value="newest">Mới nhất trước</option>
                  <option value="value_desc">Mức giảm cao nhất</option>
                  <option value="expiring">Sắp hết hạn trước</option>
                  <option value="code">Theo mã A → Z</option>
                </select>
              </label>
            </div>
          </div>

          {pageRows.length === 0 ? (
            <div className="admin-empty-box">

              <strong>Không có mã giảm giá phù hợp</strong>
              <span>Thử đổi bộ lọc hoặc tạo mã khuyến mãi mới.</span>
            </div>
          ) : (
            <div className="ap-table-wrap ap-table-wrap--standalone">
              <div className="ap-table-head">
                <span>Mã &amp; thời hạn</span>
                <span>Mức giảm &amp; điều kiện</span>
                <span>Trạng thái</span>
                <span>Thao tác</span>
              </div>
              <div className="ap-rows ap-rows--portrait-grid acp-rows--portrait-grid">
                {pageRows.map((item) => {
                  const status = couponStatus(item);
                  const activeNow = status.key === 'active';
                  const isBusy = busyId === item.id;

                  return (
                    <article
                      key={item.id}
                      className={`ap-row ${activeNow ? '' : 'is-hidden'}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => view(item)}
                      onKeyDown={(event) => {
                        if (event.target !== event.currentTarget) return;
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          view(item);
                        }
                      }}
                    >
                      <div className="apk-cell-name">
                        <div className="ao-code-line">
                          <span className="ao-code-text">{item.code}</span>
                          <button
                            type="button"
                            className={`ao-copy-icon ${copiedCode === item.code ? 'is-copied' : ''}`}
                            title="Sao chép mã"
                            aria-label={`Sao chép mã ${item.code}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              copyCode(item.code);
                            }}
                          >
                            {copiedCode === item.code ? <Check size={13} /> : <Copy size={13} />}
                          </button>
                        </div>
                        <small title={item.description || formatCouponRange(item)}>
                          {item.description ? `${item.description} · ` : ''}
                          {formatCouponRange(item)}
                        </small>
                      </div>

                      <div className="ap-cell-price">
                        <div className="ap-cell-price__main">
                          <strong>{formatDiscountValue(item)}</strong>
                          <span className="ap-badge-pill">
                            {item.discountType === 'PERCENTAGE' ? 'Phần trăm' : 'Cố định'}
                          </span>
                        </div>
                        <small>
                          Đơn từ {formatCurrency(item.minimumOrderValue || 0)}
                          {item.usageLimit ? ` · ${item.usedCount || 0}/${item.usageLimit} lượt` : ` · Đã dùng ${item.usedCount || 0}`}
                        </small>
                      </div>

                      <div className="ap-cell-status">
                        <span className={getCouponBadgeClass(status.key)}>
                          {status.label}
                        </span>
                      </div>

                      <div className="ap-cell-actions" onClick={(event) => event.stopPropagation()}>
                        <button
                          type="button"
                          className={`ao-quick-btn ${item.isActive ? 'ao-quick-btn--view' : 'ao-quick-btn--confirm'} pressable`}
                          disabled={isBusy}
                          onClick={() => toggle(item)}
                        >

                          {item.isActive ? 'Tắt' : 'Bật'}
                        </button>

                        <AdminActionMenu
                          items={[
                            { label: 'Xem thông tin',  onClick: () => view(item) },
                            { label: 'Sửa', onClick: () => edit(item) },
                            { label: item.isActive ? 'Tắt mã' : 'Bật mã', onClick: () => toggle(item) },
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

      {viewing && (
        <CouponDetailModal
          item={viewing}
          busy={busyId === viewing.id}
          onClose={() => setViewing(null)}
          onEdit={edit}
          onToggle={toggle}
          onCopy={copyCode}
          copiedCode={copiedCode}
        />
      )}

      {formOpen && (
        <AdminCrudModal
          title={editing ? `Chỉnh sửa mã ${editing.code}` : 'Tạo mã giảm giá mới'}
          description={editing ? 'Cập nhật mức giảm, giới hạn lượt dùng và thời gian áp dụng.' : 'Thiết lập voucher khuyến mãi mới cho cửa hàng.'}
          submitLabel={editing ? 'Lưu thay đổi' : 'Tạo mã'}
          className="ao-order-crud-modal ap-crud-modal"
          onClose={reset}
          onSubmit={submit}
        >
          <div className="ap-modal-content">
            <div className="ap-tab-pane">
              <div className="ap-inline-2">
                <Field label="Mã giảm giá" className="ap-field-wide-mobile">
                  <input
                    required
                    maxLength={60}
                    value={form.code}
                    placeholder="VD: HAIPREMIUM10"
                    onChange={(e) => setForm({ ...form, code: e.target.value.replace(/\s+/g, '').toUpperCase() })}
                  />
                </Field>
                <Field label="Mô tả ngắn" className="ap-field-wide-mobile">
                  <textarea
                    className="ap-short-description"
                    rows={2}
                    maxLength={500}
                    value={form.description}
                    placeholder="VD: Giảm 10% cho đơn từ 100k..."
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                  />
                </Field>
              </div>

              <h3 className="ap-form-section-title">Mức giảm</h3>
              <div className={form.discountType === 'PERCENTAGE' ? 'ap-inline-3' : 'ap-inline-2'}>
                <Field label="Loại giảm">
                  <select
                    value={form.discountType}
                    onChange={(e) => setForm({
                      ...form,
                      discountType: e.target.value,
                      maximumDiscount: e.target.value === 'FIXED_AMOUNT' ? '' : form.maximumDiscount,
                    })}
                  >
                    <option value="PERCENTAGE">Phần trăm (%)</option>
                    <option value="FIXED_AMOUNT">Số tiền cố định</option>
                  </select>
                </Field>
                <Field label={form.discountType === 'PERCENTAGE' ? 'Giá trị (%)' : 'Giá trị (VNĐ)'}>
                  <input
                    required
                    type="number"
                    min="0.01"
                    max={form.discountType === 'PERCENTAGE' ? '100' : undefined}
                    step="any"
                    value={form.discountValue}
                    onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
                  />
                </Field>
                {form.discountType === 'PERCENTAGE' && (
                  <Field label="Giảm tối đa (VNĐ)" className="ap-field-wide-mobile">
                    <input
                      type="number"
                      min="0"
                      value={form.maximumDiscount}
                      placeholder="Không giới hạn"
                      onChange={(e) => setForm({ ...form, maximumDiscount: e.target.value })}
                    />
                  </Field>
                )}
              </div>

              <h3 className="ap-form-section-title">Điều kiện sử dụng</h3>
              <div className="ap-inline-3">
                <Field label="Đơn tối thiểu (VNĐ)" className="ap-field-wide-mobile">
                  <input
                    type="number"
                    min="0"
                    value={form.minimumOrderValue}
                    onChange={(e) => setForm({ ...form, minimumOrderValue: e.target.value })}
                  />
                </Field>
                <Field label="Tổng lượt dùng">
                  <input
                    type="number"
                    min="0"
                    value={form.usageLimit}
                    placeholder="Không giới hạn"
                    onChange={(e) => setForm({ ...form, usageLimit: e.target.value })}
                  />
                </Field>
                <Field label="Mỗi khách tối đa">
                  <input
                    required
                    type="number"
                    min="1"
                    value={form.usageLimitPerUser}
                    onChange={(e) => setForm({ ...form, usageLimitPerUser: e.target.value })}
                  />
                </Field>
              </div>

              <h3 className="ap-form-section-title">Thời gian và trạng thái</h3>
              <div className="ap-inline-3">
                <Field label="Ngày bắt đầu" className="ap-field-wide-mobile">
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                  />
                </Field>
                <Field label="Ngày kết thúc" className="ap-field-wide-mobile">
                  <input
                    type="date"
                    min={form.startDate || undefined}
                    value={form.endDate}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                  />
                </Field>
                <div className="form-field ap-field-wide-mobile">
                  <span>Trạng thái</span>
                  <label className={`ap-toggle-pill apk-full-toggle ${form.isActive ? 'is-on' : ''}`}>
                    <input
                      type="checkbox"
                      aria-label="Bật mã giảm giá"
                      checked={form.isActive}
                      onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    />
                    <span>{form.isActive ? 'Đang bật' : 'Đang tắt'}</span>
                  </label>
                </div>
              </div>
            </div>
          </div>
        </AdminCrudModal>
      )}
    </>
  );
}
