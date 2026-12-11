import { useEffect, useState } from 'react';
import { api } from '../../../services/api/client';
import { formatCurrency } from '../../catalog/productData';
import { formatServiceDate } from '../../services/serviceRecords';
import { AdminCrudModal, Field } from '../shared/Shared';
import { ServerPagination } from '../shared/ServerPagination';

const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

export function FinanceAdmin({ notify, refreshSignal = 0 }) {
  const [from, setFrom] = useState(() => `${today().slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [rev, setRev] = useState(0);
  const [editing, setEditing] = useState(null);
  const [cost, setCost] = useState('');
  const [extra, setExtra] = useState('');

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError('');
    const query = new URLSearchParams({ from, to, page: String(page), limit: '30' });
    api.get(`/admin/finance?${query}`, { auth: true })
      .then((p) => {
        if (live) {
          setRows(p.data);
          setMeta(p.pagination);
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => { live = false; };
  }, [from, to, page, rev, refreshSignal]);

  const openEdit = (row) => {
    setEditing(row);
    setCost(row.unitCost != null ? String(row.unitCost) : '');
    setExtra(String(row.extra ?? 0));
  };

  const save = async () => {
    if (!editing) return;
    try {
      const body = { extraCost: Number(extra || 0) };
      if (editing.itemCount === 1) {
        if (cost.trim() !== '') {
          body.unitCostSnapshot = Number(cost);
        } else if (editing.unitCost != null) {
          body.unitCostSnapshot = null;
        }
      }
      const p = await api.put(`/admin/orders/${editing.id}`, body, { auth: true });
      notify(p.message);
      setEditing(null);
      setRev((n) => n + 1);
    } catch (e) {
      notify(e.message, 'error');
    }
  };

  const download = async () => {
    try {
      const blob = await api.get(`/admin/finance/export?${new URLSearchParams({ from, to })}`, {
        auth: true,
        responseType: 'blob',
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `hai-premium-${from}-${to}.csv`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      notify(e.message, 'error');
    }
  };

  const summary = meta?.summary || {};
  return (
    <div className="hp-admin-extension">
      <div className="hp-admin-metrics">
        <div>Doanh thu<strong>{formatCurrency(summary.revenue || 0)}</strong></div>
        <div>Lợi nhuận đã xác định<strong>{formatCurrency(summary.knownProfit || 0)}</strong></div>
        <div>Chưa có giá vốn<strong>{summary.missing || 0} đơn</strong></div>
      </div>
      <section className="admin-panel hp-admin-panel">
        <div className="admin-panel__head">
          <div>
            <h2>Chi tiết lợi nhuận đơn hàng</h2>
            <p>Chỉ tính đơn đã hoàn thành. Lợi nhuận không tự coi giá vốn chưa nhập là 0.</p>
          </div>
          <button className="button button--primary pressable" type="button" disabled={loading} onClick={download}>
            Xuất CSV
          </button>
        </div>
        <div className="hp-admin-toolbar">
          <div className="hp-admin-toolbar__group">
            <label>Từ <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></label>
            <label>Đến <input type="date" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></label>
          </div>
          {loading && <span className="hp-admin-muted">Đang tải...</span>}
        </div>
        {error && <p role="alert">{error}</p>}
        {rows.length === 0 && !loading ? (
          <p className="hp-admin-empty">Không có đơn hàng hoàn thành trong khoảng ngày đã chọn.</p>
        ) : (
          <div className="hp-admin-table-scroll">
            <table className="hp-admin-table hp-admin-table--responsive">
              <thead>
                <tr>
                  <th>Mã đơn</th>
                  <th>Bàn giao</th>
                  <th className="is-num">Doanh thu</th>
                  <th className="is-num">Giá vốn</th>
                  <th className="is-num">Chi phí</th>
                  <th className="is-num">Lợi nhuận</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td data-label="Mã đơn"><code>{r.orderCode}</code></td>
                    <td data-label="Bàn giao"><span>{formatServiceDate(r.completedAt)}</span></td>
                    <td data-label="Doanh thu" className="is-num"><strong>{formatCurrency(r.revenue)}</strong></td>
                    <td data-label="Giá vốn" className="is-num"><span>{r.cost == null ? 'Chưa nhập' : formatCurrency(r.cost)}</span></td>
                    <td data-label="Chi phí" className="is-num"><span>{formatCurrency(r.extra)}</span></td>
                    <td data-label="Lợi nhuận" className="is-num"><strong>{r.profit == null ? '—' : formatCurrency(r.profit)}</strong></td>
                    <td className="is-action">
                      <button type="button" className="ao-foot-btn" onClick={() => openEdit(r)}>
                        Sửa chi phí
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <ServerPagination meta={meta} loading={loading} onPage={setPage} />
      </section>
      {summary.byProduct?.length > 0 && (
        <section className="admin-panel hp-admin-panel">
          <div className="admin-panel__head">
            <div>
              <h2>Kết quả theo sản phẩm</h2>
              <p>Tổng hợp doanh thu và lợi nhuận đã xác định theo từng sản phẩm trong kỳ báo cáo.</p>
            </div>
          </div>
          <div className="hp-admin-table-scroll">
            <table className="hp-admin-table hp-admin-table--responsive">
              <thead>
                <tr>
                  <th>Sản phẩm</th>
                  <th className="is-num">Doanh thu</th>
                  <th className="is-num">Lợi nhuận đã xác định</th>
                  <th className="is-num">Gói chưa có giá vốn</th>
                </tr>
              </thead>
              <tbody>
                {summary.byProduct.map((r) => (
                  <tr key={r.productId}>
                    <td data-label="Sản phẩm"><strong>{r.name}</strong></td>
                    <td data-label="Doanh thu" className="is-num"><strong>{formatCurrency(r.revenue)}</strong></td>
                    <td data-label="Lợi nhuận đã xác định" className="is-num"><strong>{formatCurrency(r.knownProfit)}</strong></td>
                    <td data-label="Gói chưa có giá vốn" className="is-num"><span>{r.missing}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {editing && (
        <AdminCrudModal
          title="Cập nhật chi phí"
          description={editing.itemCount === 1
            ? `${editing.orderCode} · giá vốn theo 1 gói (bỏ trống để xóa giá vốn)`
            : `${editing.orderCode} · đơn nhiều gói chỉ sửa chi phí phát sinh`}
          submitLabel="Lưu"
          onClose={() => setEditing(null)}
          onSubmit={save}
        >
          {editing.itemCount === 1 && (
            <Field label="Giá vốn mỗi gói">
              <input type="number" min="0" step="0.01" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="Chưa nhập" />
            </Field>
          )}
          <Field label="Chi phí phát sinh của đơn">
            <input type="number" min="0" step="0.01" value={extra} onChange={(e) => setExtra(e.target.value)} />
          </Field>
        </AdminCrudModal>
      )}
    </div>
  );
}
