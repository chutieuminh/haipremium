import { useEffect, useMemo, useState } from 'react';
import { api } from '../../../services/api/client';
import { formatCurrency } from '../../catalog/productData';
import { formatServiceDate } from '../../services/serviceRecords';
import { AdminCrudModal, AdminSearchInput, AdminStateBox, Field } from '../shared/Shared';
import { ServerPagination } from '../shared/ServerPagination';

const todayStr = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

const shiftDays = (ymd, delta) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
};

const buildPresets = () => {
  const now = todayStr();
  const [y, m] = now.split('-').map(Number);
  const firstThisMonth = `${now.slice(0, 7)}-01`;
  const firstPrevMonth = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10);
  const lastPrevMonth = new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10);
  const firstThisYear = `${y}-01-01`;
  return [
    { key: 'today', label: 'Hôm nay', from: now, to: now },
    { key: '7d', label: '7 ngày qua', from: shiftDays(now, -6), to: now },
    { key: 'this_month', label: 'Tháng này', from: firstThisMonth, to: now },
    { key: 'last_month', label: 'Tháng trước', from: firstPrevMonth, to: lastPrevMonth },
    { key: 'this_year', label: 'Năm nay', from: firstThisYear, to: now },
  ];
};

const formatMargin = (profit, revenue) => {
  if (profit == null || !Number.isFinite(Number(profit))) return null;
  const rev = Number(revenue || 0);
  if (rev <= 0) return null;
  return `${((Number(profit) / rev) * 100).toFixed(1)}%`;
};

const formatShortRange = (from, to) => {
  const fmt = (s) => (s && s.length === 10 ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : s);
  return from === to ? fmt(from) : `${fmt(from)} – ${fmt(to)}`;
};

export function FinanceAdmin({ notify, refreshSignal = 0, onLoadingChange }) {
  const presets = useMemo(() => buildPresets(), []);
  const [from, setFrom] = useState(() => `${todayStr().slice(0, 7)}-01`);
  const [to, setTo] = useState(todayStr);
  const [view, setView] = useState('orders'); // 'orders' | 'products'
  const [filter, setFilter] = useState('all'); // 'all' | 'known' | 'missing'
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [productSort, setProductSort] = useState('revenue'); // 'revenue' | 'profit' | 'missing'
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [rev, setRev] = useState(0);
  const [editing, setEditing] = useState(null);
  const [cost, setCost] = useState('');
  const [extra, setExtra] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 220);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    onLoadingChange?.(true);
    setError('');
    const query = new URLSearchParams({ from, to, page: String(page), limit: '30' });
    if (filter !== 'all') query.set('filter', filter);
    if (debouncedSearch) query.set('q', debouncedSearch);
    api.get(`/admin/finance?${query}`, { auth: true })
      .then((p) => {
        if (live) {
          setRows(p.data || []);
          setMeta(p.pagination || null);
        }
      })
      .catch((e) => {
        if (live) setError(e.message || 'Không tải được dữ liệu báo cáo.');
      })
      .finally(() => {
        if (live) {
          setLoading(false);
          onLoadingChange?.(false);
        }
      });
    return () => {
      live = false;
      onLoadingChange?.(false);
    };
  }, [from, to, filter, debouncedSearch, page, rev, refreshSignal, onLoadingChange]);

  const applyPreset = (preset) => {
    setFrom(preset.from);
    setTo(preset.to);
    setPage(1);
  };

  const handleFromChange = (value) => {
    if (!value) return;
    setFrom(value);
    if (to && value > to) setTo(value);
    setPage(1);
  };

  const handleToChange = (value) => {
    if (!value) return;
    setTo(value);
    if (from && value < from) setFrom(value);
    setPage(1);
  };

  const openEdit = (row) => {
    setEditing(row);
    setCost(row.unitCost != null ? String(row.unitCost) : '');
    setExtra(String(row.extra ?? 0));
  };

  const save = async () => {
    if (!editing) return;
    const extraNum = extra.trim() === '' ? 0 : Number(extra);
    if (!Number.isFinite(extraNum) || extraNum < 0) {
      notify('Chi phí phát sinh phải là số không âm.', 'error');
      return;
    }
    const body = { extraCost: extraNum };
    if (editing.itemCount === 1) {
      if (cost.trim() !== '') {
        const costNum = Number(cost);
        if (!Number.isFinite(costNum) || costNum < 0) {
          notify('Giá vốn phải là số không âm.', 'error');
          return;
        }
        body.unitCostSnapshot = costNum;
      } else if (editing.unitCost != null) {
        body.unitCostSnapshot = null;
      }
    }
    try {
      const p = await api.put(`/admin/orders/${editing.id}`, body, { auth: true });
      notify(p.message);
      setEditing(null);
      setRev((n) => n + 1);
    } catch (e) {
      notify(e.message, 'error');
    }
  };

  const download = async () => {
    setExporting(true);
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
    } finally {
      setExporting(false);
    }
  };

  const summary = meta?.summary || {};
  const revenue = Number(summary.revenue || 0);
  const totalCost = Number(summary.totalCost || 0);
  const totalExtra = Number(summary.totalExtra || 0);
  const totalSpend = Math.round((totalCost + totalExtra) * 100) / 100;
  const knownProfit = Number(summary.knownProfit || 0);
  const knownRevenue = Number(summary.knownRevenue || 0);
  const orderCount = Number(summary.orderCount ?? meta?.total ?? 0);
  const missing = Number(summary.missing || 0);
  const knownCount = Number(summary.knownCount ?? Math.max(0, orderCount - missing));
  const overallMargin = formatMargin(knownCount > 0 ? knownProfit : null, knownRevenue);

  const byProduct = summary.byProduct || [];
  const sortedProducts = useMemo(() => {
    const list = [...byProduct];
    if (productSort === 'profit') {
      list.sort((a, b) => (b.knownProfit - a.knownProfit) || (b.revenue - a.revenue));
    } else if (productSort === 'missing') {
      list.sort((a, b) => (b.missing - a.missing) || (b.revenue - a.revenue));
    } else {
      list.sort((a, b) => b.revenue - a.revenue);
    }
    return list;
  }, [byProduct, productSort]);

  const activePreset = presets.find((p) => p.from === from && p.to === to)?.key || '';

  const editPreview = useMemo(() => {
    if (!editing) return null;
    const revVal = Number(editing.revenue || 0);
    const extraVal = extra.trim() === '' ? 0 : Number(extra);
    const validExtra = Number.isFinite(extraVal) && extraVal >= 0 ? extraVal : 0;
    let totalCostVal = editing.cost;
    if (editing.itemCount === 1) {
      if (cost.trim() === '') {
        totalCostVal = null;
      } else {
        const unit = Number(cost);
        totalCostVal = Number.isFinite(unit) && unit >= 0 ? Math.round(unit * (editing.quantity || 1) * 100) / 100 : null;
      }
    }
    const profitVal = totalCostVal == null ? null : Math.round((revVal - totalCostVal - validExtra) * 100) / 100;
    return {
      revenue: revVal,
      totalCost: totalCostVal,
      extra: validExtra,
      profit: profitVal,
      margin: formatMargin(profitVal, revVal),
    };
  }, [editing, cost, extra]);

  const jumpToMissing = () => {
    setView('orders');
    setFilter((current) => (missing > 0 && current === 'missing' ? 'all' : missing > 0 ? 'missing' : 'all'));
    setPage(1);
  };

  return (
    <div className="hp-admin-extension hp-fin-page">
      <div className="hp-fin-topbar">
        <div className="hp-fin-presets" role="group" aria-label="Chọn nhanh kỳ báo cáo">
          {presets.map((preset) => (
            <button
              key={preset.key}
              type="button"
              className={`hp-fin-preset ${activePreset === preset.key ? 'is-active' : ''}`}
              onClick={() => applyPreset(preset)}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <div className="hp-fin-range-actions">
          <div className="hp-fin-date-group">
            <label className="hp-fin-date-field">
              <span>Từ</span>
              <input type="date" value={from} onChange={(e) => handleFromChange(e.target.value)} />
            </label>
            <label className="hp-fin-date-field">
              <span>Đến</span>
              <input type="date" value={to} min={from || undefined} onChange={(e) => handleToChange(e.target.value)} />
            </label>
          </div>
          <button
            className="button button--primary pressable hp-fin-export-btn"
            type="button"
            disabled={loading || exporting}
            onClick={download}
          >
            {exporting ? 'Đang xuất...' : 'Xuất CSV'}
          </button>
        </div>
      </div>

      <div className="hp-fin-kpis">
        <div className="hp-fin-kpi">
          <span className="hp-fin-kpi__label">Doanh thu</span>
          <strong className="hp-fin-kpi__value">{formatCurrency(revenue)}</strong>
          <small className="hp-fin-kpi__sub">{orderCount} đơn hoàn thành</small>
        </div>

        <div className="hp-fin-kpi">
          <span className="hp-fin-kpi__label">Tổng vốn & chi phí</span>
          <strong className="hp-fin-kpi__value">{formatCurrency(totalSpend)}</strong>
          <small className="hp-fin-kpi__sub">
            Vốn {formatCurrency(totalCost)} · Phát sinh {formatCurrency(totalExtra)}
          </small>
        </div>

        <div className="hp-fin-kpi">
          <span className="hp-fin-kpi__label">Lợi nhuận đã xác định</span>
          <strong className={`hp-fin-kpi__value ${knownCount > 0 ? (knownProfit > 0 ? 'is-pos' : knownProfit < 0 ? 'is-neg' : '') : ''}`}>
            {formatCurrency(knownProfit)}
          </strong>
          <small className="hp-fin-kpi__sub">
            {overallMargin ? `Biên LN ${overallMargin} · ${knownCount} đơn đủ vốn` : `${knownCount} đơn đủ giá vốn`}
          </small>
        </div>

        <button
          type="button"
          className={`hp-fin-kpi hp-fin-kpi--action ${missing > 0 ? 'is-warn' : 'is-ok'} ${view === 'orders' && filter === 'missing' ? 'is-selected' : ''}`}
          onClick={jumpToMissing}
        >
          <span className="hp-fin-kpi__label">Chưa có giá vốn</span>
          <strong className="hp-fin-kpi__value">{missing} đơn</strong>
          <small className="hp-fin-kpi__sub">
            {missing > 0
              ? (view === 'orders' && filter === 'missing' ? 'Đang lọc đơn thiếu vốn' : 'Bấm để lọc & nhập vốn')
              : 'Đã nhập đủ 100%'}
          </small>
        </button>
      </div>

      <section className="admin-panel hp-admin-panel hp-fin-panel">
        <div className="hp-fin-panel__head">
          <div className="hp-fin-view-tabs" role="tablist" aria-label="Góc nhìn báo cáo">
            <button
              type="button"
              role="tab"
              aria-selected={view === 'orders'}
              className={`hp-fin-view-tab ${view === 'orders' ? 'is-active' : ''}`}
              onClick={() => setView('orders')}
            >
              Theo đơn hàng <span>{orderCount}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'products'}
              className={`hp-fin-view-tab ${view === 'products' ? 'is-active' : ''}`}
              onClick={() => setView('products')}
            >
              Theo sản phẩm <span>{byProduct.length}</span>
            </button>
          </div>
          <span className="hp-fin-period-note">
            {loading ? 'Đang cập nhật...' : `Kỳ ${formatShortRange(from, to)} · Chỉ tính đơn hoàn thành`}
          </span>
        </div>

        {error && <AdminStateBox variant="error" message={error} actionLabel="Thử lại" onAction={() => setRev((n) => n + 1)} />}

        {view === 'orders' ? (
          <>
            <div className="hp-fin-toolbar">
              <div className="hp-fin-pills" role="group" aria-label="Lọc theo tình trạng giá vốn">
                <button
                  type="button"
                  className={`hp-fin-pill ${filter === 'all' ? 'is-active' : ''}`}
                  onClick={() => { setFilter('all'); setPage(1); }}
                >
                  Tất cả ({orderCount})
                </button>
                <button
                  type="button"
                  className={`hp-fin-pill ${filter === 'known' ? 'is-active' : ''}`}
                  onClick={() => { setFilter('known'); setPage(1); }}
                >
                  Đủ giá vốn ({knownCount})
                </button>
                <button
                  type="button"
                  className={`hp-fin-pill ${filter === 'missing' ? 'is-active' : ''} ${missing > 0 ? 'has-warn' : ''}`}
                  onClick={() => { setFilter('missing'); setPage(1); }}
                >
                  Chưa có giá vốn ({missing})
                </button>
              </div>
              <AdminSearchInput
                value={search}
                onChange={setSearch}
                placeholder="Tìm mã đơn, tên khách..."
                ariaLabel="Tìm đơn hàng trong báo cáo"
                className="hp-fin-search"
              />
            </div>

            {loading && rows.length === 0 ? (
              <AdminStateBox variant="loading" message="Đang tải dữ liệu báo cáo..." />
            ) : rows.length === 0 ? (
              <AdminStateBox
                variant="empty"
                title="Không có đơn hàng phù hợp"
                message={debouncedSearch || filter !== 'all'
                  ? 'Không tìm thấy đơn hàng nào khớp với bộ lọc hiện tại.'
                  : 'Không có đơn hàng hoàn thành trong khoảng ngày đã chọn.'}
              />
            ) : (
              <div className="hp-admin-table-scroll">
                <table className="hp-admin-table hp-admin-table--responsive hp-finance-orders-table">
                  <thead>
                    <tr>
                      <th>Đơn hàng</th>
                      <th>Bàn giao</th>
                      <th className="is-num">Doanh thu</th>
                      <th className="is-num">Giá vốn</th>
                      <th className="is-num">Chi phí</th>
                      <th className="is-num">Lợi nhuận</th>
                      <th className="is-num">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => {
                      const rowMargin = formatMargin(r.profit, r.revenue);
                      const needsCost = r.cost == null;
                      return (
                        <tr key={r.id} className={needsCost ? 'is-missing-cost' : ''}>
                          <td data-label="Đơn hàng">
                            <div className="hp-fin-order-cell">
                              <code>{r.orderCode}</code>
                              <small>
                                {r.customerName || 'Khách lẻ'}
                                {r.itemCount > 1 ? ` · ${r.itemCount} gói` : ''}
                              </small>
                            </div>
                          </td>
                          <td data-label="Bàn giao">
                            <span className="hp-fin-date-text">{formatServiceDate(r.completedAt)}</span>
                          </td>
                          <td data-label="Doanh thu" className="is-num">
                            <strong className="hp-fin-num">{formatCurrency(r.revenue)}</strong>
                          </td>
                          <td data-label="Giá vốn" className="is-num">
                            {needsCost ? (
                              <span className="hp-fin-badge is-warn">Chưa nhập</span>
                            ) : (
                              <span className="hp-fin-num">{formatCurrency(r.cost)}</span>
                            )}
                          </td>
                          <td data-label="Chi phí" className="is-num">
                            <span className="hp-fin-num hp-fin-muted-num">
                              {r.extra > 0 ? formatCurrency(r.extra) : '—'}
                            </span>
                          </td>
                          <td data-label="Lợi nhuận" className="is-num">
                            {r.profit == null ? (
                              <span className="hp-fin-profit is-missing">—</span>
                            ) : (
                              <div className="hp-fin-profit-cell">
                                <strong className={`hp-fin-profit ${r.profit > 0 ? 'is-pos' : r.profit < 0 ? 'is-neg' : ''}`}>
                                  {formatCurrency(r.profit)}
                                </strong>
                                {rowMargin && <small className="hp-fin-margin">{rowMargin}</small>}
                              </div>
                            )}
                          </td>
                          <td className="is-action is-num">
                            <button
                              type="button"
                              className={`ao-foot-btn hp-fin-row-btn ${needsCost ? 'is-needs-cost' : ''}`}
                              onClick={() => openEdit(r)}
                            >
                              {needsCost ? 'Nhập giá vốn' : 'Sửa chi phí'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <ServerPagination meta={meta} loading={loading} onPage={setPage} />
          </>
        ) : (
          <>
            <div className="hp-fin-toolbar">
              <div className="hp-fin-pills" role="group" aria-label="Sắp xếp sản phẩm">
                <button
                  type="button"
                  className={`hp-fin-pill ${productSort === 'revenue' ? 'is-active' : ''}`}
                  onClick={() => setProductSort('revenue')}
                >
                  Doanh thu cao nhất
                </button>
                <button
                  type="button"
                  className={`hp-fin-pill ${productSort === 'profit' ? 'is-active' : ''}`}
                  onClick={() => setProductSort('profit')}
                >
                  Lợi nhuận cao nhất
                </button>
                <button
                  type="button"
                  className={`hp-fin-pill ${productSort === 'missing' ? 'is-active' : ''}`}
                  onClick={() => setProductSort('missing')}
                >
                  Thiếu giá vốn
                </button>
              </div>
              <span className="hp-fin-count-note">{sortedProducts.length} sản phẩm trong kỳ</span>
            </div>

            {loading && sortedProducts.length === 0 ? (
              <AdminStateBox variant="loading" message="Đang tải thống kê sản phẩm..." />
            ) : sortedProducts.length === 0 ? (
              <AdminStateBox
                variant="empty"
                title="Chưa có dữ liệu sản phẩm"
                message="Chưa có sản phẩm phát sinh doanh thu trong khoảng ngày đã chọn."
              />
            ) : (
              <div className="hp-admin-table-scroll">
                <table className="hp-admin-table hp-admin-table--responsive hp-finance-products-table">
                  <thead>
                    <tr>
                      <th>Sản phẩm</th>
                      <th className="is-num">SL bán</th>
                      <th className="is-num">Doanh thu</th>
                      <th className="is-num">Giá vốn</th>
                      <th className="is-num">Lợi nhuận</th>
                      <th className="is-num">Tình trạng vốn</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedProducts.map((r) => {
                      const sharePct = revenue > 0 ? Math.min(100, Math.max(0, (r.revenue / revenue) * 100)) : 0;
                      const prodMargin = formatMargin(r.knownRevenue > 0 ? r.knownProfit : null, r.knownRevenue);
                      return (
                        <tr key={r.productId}>
                          <td data-label="Sản phẩm">
                            <div className="hp-fin-prod-cell">
                              <strong>{r.name}</strong>
                              <div className="hp-fin-share">
                                <span className="hp-fin-share__track" aria-hidden="true">
                                  <span className="hp-fin-share__fill" style={{ width: `${Math.max(sharePct, 2)}%` }} />
                                </span>
                                <small>{sharePct.toFixed(1)}% doanh thu</small>
                              </div>
                            </div>
                          </td>
                          <td data-label="SL bán" className="is-num">
                            <span className="hp-fin-num">{r.quantity ?? '—'}</span>
                          </td>
                          <td data-label="Doanh thu" className="is-num">
                            <strong className="hp-fin-num">{formatCurrency(r.revenue)}</strong>
                          </td>
                          <td data-label="Giá vốn" className="is-num">
                            <span className="hp-fin-num">{formatCurrency(r.cost || 0)}</span>
                          </td>
                          <td data-label="Lợi nhuận" className="is-num">
                            <div className="hp-fin-profit-cell">
                              <strong className={`hp-fin-profit ${r.knownRevenue > 0 ? (r.knownProfit > 0 ? 'is-pos' : r.knownProfit < 0 ? 'is-neg' : '') : 'is-missing'}`}>
                                {r.knownRevenue > 0 ? formatCurrency(r.knownProfit) : '—'}
                              </strong>
                              {prodMargin && <small className="hp-fin-margin">{prodMargin}</small>}
                            </div>
                          </td>
                          <td data-label="Tình trạng vốn" className="is-num">
                            {r.missing > 0 ? (
                              <span className="hp-fin-badge is-warn">Thiếu {r.missing} gói</span>
                            ) : (
                              <span className="hp-fin-badge is-ok">Đầy đủ</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>

      {editing && (
        <AdminCrudModal
          title="Cập nhật giá vốn & chi phí"
          description={editing.itemCount === 1
            ? `${editing.orderCode}${editing.customerName ? ` · ${editing.customerName}` : ''} · giá vốn theo 1 gói (để trống để xóa giá vốn)`
            : `${editing.orderCode}${editing.customerName ? ` · ${editing.customerName}` : ''} · đơn ${editing.itemCount} gói chỉ sửa chi phí phát sinh`}
          submitLabel="Lưu thay đổi"
          onClose={() => setEditing(null)}
          onSubmit={save}
        >
          {editing.itemCount === 1 && (
            <Field label={`Giá vốn mỗi gói${editing.quantity > 1 ? ` (× ${editing.quantity} gói)` : ''}`}>
              <input
                type="number"
                min="0"
                step="0.01"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                placeholder="Chưa nhập"
              />
            </Field>
          )}
          <Field label="Chi phí phát sinh của đơn">
            <input
              type="number"
              min="0"
              step="0.01"
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
              placeholder="0"
            />
          </Field>
          {editPreview && (
            <div className="hp-fin-edit-preview" aria-live="polite">
              <div>
                <span>Doanh thu đơn</span>
                <strong>{formatCurrency(editPreview.revenue)}</strong>
              </div>
              <div>
                <span>Tổng giá vốn</span>
                <strong>{editPreview.totalCost == null ? 'Chưa nhập' : formatCurrency(editPreview.totalCost)}</strong>
              </div>
              <div>
                <span>Chi phí phát sinh</span>
                <strong>{formatCurrency(editPreview.extra)}</strong>
              </div>
              <div className="is-total">
                <span>Lợi nhuận dự kiến</span>
                <strong className={editPreview.profit == null ? 'is-missing' : editPreview.profit > 0 ? 'is-pos' : editPreview.profit < 0 ? 'is-neg' : ''}>
                  {editPreview.profit == null
                    ? 'Chưa xác định'
                    : `${formatCurrency(editPreview.profit)}${editPreview.margin ? ` (${editPreview.margin})` : ''}`}
                </strong>
              </div>
            </div>
          )}
        </AdminCrudModal>
      )}
    </div>
  );
}
