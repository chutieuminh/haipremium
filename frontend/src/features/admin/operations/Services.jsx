import { useEffect, useState } from 'react';
import { api } from '../../../services/api/client';
import { formatServiceDate, remainingTimeLabel } from '../../services/serviceRecords';
import { useServiceClock } from '../../services/useServiceClock';
import { AdminCrudModal, AdminSearchInput, AdminStateBox, Field } from '../shared/Shared';
import { ServerPagination } from '../shared/ServerPagination';
import { toVnDateTimeLocal, toVnIsoString } from '../shared/vnDateTime';

const filters = [
  ['all', 'Tất cả'],
  ['active', 'Còn hạn'],
  ['expiring', 'Sắp hết hạn'],
  ['expired', 'Hết hạn'],
  ['unknown', 'Chưa xác nhận hạn'],
  ['renewal', 'Chờ gia hạn'],
];

export function ServicesAdmin({ data = [], serverMeta, serverLoading, setServerPage, setServerQuery, notify, reload }) {
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ activatedAt: '', expiresAt: '', warrantyExpiresAt: '' });
  const now = useServiceClock();

  useEffect(() => {
    const t = setTimeout(() => setServerQuery(filter, 'expiry', query.trim()), 200);
    return () => clearTimeout(t);
  }, [filter, query, setServerQuery]);

  const edit = (row) => {
    setEditing(row);
    setForm({
      activatedAt: toVnDateTimeLocal(row.activatedAt || row.order?.completedAt),
      expiresAt: toVnDateTimeLocal(row.expiresAt),
      warrantyExpiresAt: toVnDateTimeLocal(row.warrantyExpiresAt),
    });
  };

  const save = async () => {
    try {
      const dates = Object.fromEntries(
        Object.entries(form)
          .filter(([, v]) => String(v || '').trim())
          .map(([k, v]) => [k, toVnIsoString(v)]),
      );
      if (!Object.keys(dates).length) {
        notify('Vui lòng nhập mốc cần sửa.', 'error');
        return;
      }
      const p = await api.put(`/admin/orders/${editing.order.id}`, { serviceDates: dates }, { auth: true });
      notify(p.message);
      setEditing(null);
      await reload();
    } catch (e) {
      notify(e.message, 'error');
    }
  };

  return (
    <div className="hp-admin-extension">
      <div className="hp-admin-metrics">
        {filters.slice(1).map(([k, label]) => (
          <button type="button" className={filter === k ? 'selected' : ''} key={k} onClick={() => setFilter(k)}>
            {label}
            <strong>{serverMeta?.summary?.[k] ?? 0}</strong>
          </button>
        ))}
      </div>
      <section className="admin-panel hp-admin-panel">
        <div className="admin-panel__head">
          <div>
            <h2>Danh sách dịch vụ khách hàng</h2>
            <p>Theo dõi thời hạn sử dụng, bảo hành và cập nhật nhanh ngày hết hạn cho từng đơn hàng.</p>
          </div>
        </div>
        <div className="hp-admin-toolbar">
          <div className="hp-admin-filters" role="tablist" aria-label="Lọc trạng thái dịch vụ">
            {filters.map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={filter === k}
                className={filter === k ? 'selected' : ''}
                onClick={() => setFilter(k)}
              >
                {label}
              </button>
            ))}
          </div>
          <AdminSearchInput
            value={query}
            onChange={setQuery}
            placeholder="Tìm khách, email, SĐT, mã đơn..."
            ariaLabel="Tìm dịch vụ"
          />
        </div>
        {serverLoading && data.length === 0 ? (
          <AdminStateBox variant="loading" message="Đang tải danh sách dịch vụ..." />
        ) : !data.length ? (
          <AdminStateBox
            variant="empty"
            title="Không có dịch vụ phù hợp"
            message="Thử chọn bộ lọc trạng thái khác hoặc thay đổi từ khóa tìm kiếm."
          />
        ) : (
          <div className="hp-admin-table-scroll">
            <table className="hp-admin-table hp-admin-table--responsive hp-services-table">
              <thead>
                <tr>
                  <th>Khách hàng / Mã đơn</th>
                  <th>Dịch vụ</th>
                  <th>Kích hoạt</th>
                  <th>Hạn sử dụng</th>
                  <th>Bảo hành</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {data.map((row) => {
                  const end = row.expiresAt ? new Date(row.expiresAt).getTime() : null;
                  const delta = end == null ? null : end - now;
                  const state = end == null ? 'Chưa xác nhận' : delta <= 0 ? 'Hết hạn' : delta <= 7 * 86400000 ? 'Sắp hết hạn' : 'Hoạt động';
                  const badgeClass = end == null
                    ? 'status-badge--pending'
                    : delta <= 0
                      ? 'status-badge--cancelled'
                      : delta <= 7 * 86400000
                        ? 'status-badge--pending'
                        : 'status-badge--completed';
                  return (
                    <tr key={row.id}>
                      <td data-label="Khách hàng / Mã đơn">
                        <div>
                          <strong>{row.order?.customerName || 'Khách hàng'}</strong>
                          <small>{row.order?.customerEmail}</small>
                          <small><code>{row.order?.orderCode}</code></small>
                        </div>
                      </td>
                      <td data-label="Dịch vụ">
                        <div>
                          <strong>{row.productName}</strong>
                          <small>{row.packageName} × {row.quantity}</small>
                        </div>
                      </td>
                      <td data-label="Kích hoạt">
                        <span>{formatServiceDate(row.activatedAt || row.order?.completedAt)}</span>
                      </td>
                      <td data-label="Hạn sử dụng">
                        <div>
                          <span>{formatServiceDate(row.expiresAt)}</span>
                          <small>{remainingTimeLabel(delta)}</small>
                        </div>
                      </td>
                      <td data-label="Bảo hành">
                        <div>
                          <span>{formatServiceDate(row.warrantyExpiresAt)}</span>
                          <small>
                            {row.warrantyExpiresAt
                              ? remainingTimeLabel(new Date(row.warrantyExpiresAt).getTime() - now)
                              : (row.warrantyModeSnapshot === 'none' ? 'Không bảo hành' : 'Chưa xác nhận')}
                          </small>
                        </div>
                      </td>
                      <td data-label="Trạng thái">
                        <div>
                          <span className={`status-badge ${badgeClass}`}>
                            {state}
                          </span>
                          {Number(row.renewalPending) > 0 && <small>Đang chờ gia hạn</small>}
                        </div>
                      </td>
                      <td className="is-action">
                        <button type="button" className="ao-foot-btn" onClick={() => edit(row)}>
                          Cập nhật hạn
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <ServerPagination meta={serverMeta} loading={serverLoading} onPage={setServerPage} />
      </section>
      {editing && (
        <AdminCrudModal
          title="Cập nhật thời hạn"
          description={`${editing.packageName} · giờ Việt Nam`}
          submitLabel="Lưu"
          onClose={() => setEditing(null)}
          onSubmit={save}
        >
          {['activatedAt', 'expiresAt', 'warrantyExpiresAt'].map((key, i) => (
            <Field key={key} label={['Kích hoạt', 'Hết hạn sử dụng', 'Hết bảo hành'][i]}>
              <input
                type="datetime-local"
                value={form[key]}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              />
            </Field>
          ))}
        </AdminCrudModal>
      )}
    </div>
  );
}
