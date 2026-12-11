import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Clock3,
  MessageSquareText,
  Package,
  ShoppingBag,
  TrendingUp,
  UsersRound,
} from 'lucide-react';

import { assetUrl } from "../../../services/api/client";
import { formatCurrency } from "../../catalog/productData";
import { getOrderBadgeClass, summarizeItems } from "../orders/orders.helpers.js";

function buildRevenueSeries(rawRows = [], days = 7) {
  const map = new Map();
  for (const row of rawRows) {
    if (row?.date) map.set(String(row.date).slice(0, 10), Number(row.revenue || 0));
  }
  const list = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(today.getTime() - i * 86400000);
    const key = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d);
    const label = `${key.slice(8, 10)}/${key.slice(5, 7)}`;
    list.push({
      key,
      label,
      revenue: map.get(key) || 0,
    });
  }
  return list;
}

export function Dashboard({ data, onOpen }) {
  const [rangeDays, setRangeDays] = useState(7);
  const [selectedDayKey, setSelectedDayKey] = useState(null);

  const stats = data?.stats || {};
  const statsAvailable = Boolean(data?.stats);
  const warnings = data?.warnings || [];
  const recentOrders = data?.recentOrders || [];
  const topProducts = data?.topProducts || [];

  const series = useMemo(
    () => data?.revenueChart == null ? [] : buildRevenueSeries(data.revenueChart, rangeDays),
    [data?.revenueChart, rangeDays],
  );

  if (!data) return null;

  const selectedPoint = series.find((item) => item.key === selectedDayKey) || null;

  const rangeTotal = data?.revenueChart == null ? null : series.reduce((sum, item) => sum + item.revenue, 0);
  const maxRevenue = Math.max(...series.map((item) => item.revenue), 1);
  const completionRate = stats.totalOrders
    ? Math.round(((stats.completedOrders || 0) / stats.totalOrders) * 100)
    : 0;

  const kpiCards = [
    {
      label: 'Doanh thu tháng',
      value: statsAvailable ? formatCurrency(stats.monthRevenue) : "—",
      sub: statsAvailable ? `Hôm nay: ${formatCurrency(stats.todayRevenue)}` : "Chưa tải được",
      tone: 'emerald',
      icon: BarChart3,
      target: 'Đơn hàng',
    },
    {
      label: 'Tổng đơn hàng',
      value: statsAvailable ? stats.totalOrders : "—",
      sub: statsAvailable ? `+${stats.todayOrders || 0} đơn hôm nay` : "Chưa tải được",
      tone: 'brand',
      icon: ShoppingBag,
      target: 'Đơn hàng',
    },
    {
      label: 'Đơn cần xử lý',
      value: statsAvailable ? stats.pendingOrders : "—",
      sub: !statsAvailable ? 'Chưa tải được' : (stats.pendingOrders || 0) > 0 ? 'Chờ xác nhận & bàn giao' : 'Đã xử lý hết',
      tone: (stats.pendingOrders || 0) > 0 ? 'amber' : 'emerald',
      icon: Clock3,
      target: 'Đơn hàng',
    },
    {
      label: 'Khách hàng',
      value: statsAvailable ? stats.customers : "—",
      sub: statsAvailable ? `+${stats.newCustomers || 0} đăng ký hôm nay` : "Chưa tải được",
      tone: 'slate',
      icon: UsersRound,
      target: 'Khách hàng',
    },
  ];

  const showEveryNthLabel = rangeDays <= 7 ? 1 : rangeDays <= 14 ? 2 : 5;

  return (
    <div className="ad-dashboard">
      {/* Slim Quick Access Bar */}
      <div className="ad-quick-bar">
        <div className="ad-quick-bar__status">
          <i className="hp-stock-dot" aria-hidden="true" />
          <span>Tổng hợp dữ liệu từ máy chủ</span>
        </div>
        <div className="ad-quick-bar__links">
          <button type="button" onClick={() => onOpen('Đơn hàng')}>
            <ShoppingBag size={14} /> Đơn hàng
          </button>
          <button type="button" onClick={() => onOpen('Sản phẩm')}>
            <Package size={14} /> Sản phẩm
          </button>
          <button type="button" onClick={() => onOpen('Hỗ trợ & bảo hành')}>
            <MessageSquareText size={14} /> Hỗ trợ
          </button>
        </div>
      </div>

      {warnings.length > 0 && (
        <div className="admin-error-card" role="status">
          <div>
            <strong>Một số thống kê chưa tải được</strong>
            <p>
              {warnings.map((k) => ({
                stats: 'Tổng hợp',
                recentOrders: 'Đơn gần đây',
                topProducts: 'Sản phẩm bán chạy',
                revenueChart: 'Biểu đồ doanh thu',
                operations: 'Dịch vụ & gia hạn',
                finance: 'Lợi nhuận',
              }[k] || k)).join(', ')}. Bấm Làm mới để kiểm tra lại.
            </p>
          </div>
        </div>
      )}

      {/* Tier 1: 4 Unified Calm KPI Cards */}
      <div className="ad-kpi-grid">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <article
              key={card.label}
              className={`ad-kpi-card ad-kpi-card--${card.tone}`}
              role="button"
              tabIndex={0}
              onClick={() => onOpen(card.target)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onOpen(card.target);
                }
              }}
            >
              <div className="ad-kpi-card__top">
                <span>{card.label}</span>
                <i className="ad-kpi-card__icon" aria-hidden="true">
                  <Icon size={17} />
                </i>
              </div>
              <strong>{card.value}</strong>
              <small>{card.sub}</small>
            </article>
          );
        })}
      </div>

      {/* Operational & Finance Summary Strip */}
      {data.operations && (
        <div className="hp-admin-metrics hp-admin-dashboard-ops">
          {[
            ['Dịch vụ còn hạn', data.operations.services.active + data.operations.services.expiring, 'Dịch vụ & gia hạn'],
            ['Sắp hết hạn', data.operations.services.expiring, 'Dịch vụ & gia hạn'],
            ['Đơn gia hạn chờ', data.operations.renewals, 'Đơn hàng'],
            ['Hỗ trợ chờ', data.operations.support, 'Hỗ trợ & bảo hành'],
          ].map(([label, count, target]) => (
            <button type="button" key={label} onClick={() => onOpen(target)}>
              {label}
              <strong>{count}</strong>
            </button>
          ))}
          <button type="button" onClick={() => onOpen('Báo cáo')}>
            Lợi nhuận tháng đã xác định
            <strong>{data.finance ? formatCurrency(data.finance.knownProfit) : '—'}</strong>
            <small>{data.finance ? `${data.finance.missing} đơn chưa có giá vốn` : 'Chưa tải được'}</small>
          </button>
        </div>
      )}

      {/* Tier 2: Revenue Chart + Completion Rate & Top Products */}
      <div className="ad-analytics-grid">
        <section className="admin-panel ad-chart-panel">
          <div className="admin-panel__head ad-panel-head">
            <div>
              <h2>Doanh thu {rangeDays} ngày gần đây</h2>
              <p>
                Tổng thực thu: <strong>{rangeTotal == null ? "—" : formatCurrency(rangeTotal)}</strong> (chỉ tính đơn hoàn thành)
              </p>
            </div>
            <div className="ad-range-tabs" role="tablist" aria-label="Khoảng thời gian doanh thu">
              {[7, 14, 30].map((days) => (
                <button
                  key={days}
                  type="button"
                  role="tab"
                  aria-selected={rangeDays === days}
                  className={rangeDays === days ? 'is-active' : ''}
                  onClick={() => {
                    setRangeDays(days);
                    setSelectedDayKey(null);
                  }}
                >
                  {days} ngày
                </button>
              ))}
            </div>
          </div>

          {selectedPoint && (
            <div className="ad-chart-selected" role="status">
              <span>Ngày <strong>{selectedPoint.label}</strong></span>
              <strong>{formatCurrency(selectedPoint.revenue)}</strong>
            </div>
          )}

          <div className="ad-chart-scroll">
            <div className={`ad-chart ${rangeDays >= 30 ? 'is-dense' : rangeDays >= 14 ? 'is-medium' : ''}`}>
              {series.map((point, index) => {
                const heightPct = point.revenue > 0
                  ? Math.max(8, Math.round((point.revenue / maxRevenue) * 100))
                  : 3;
                const showLabel = index === series.length - 1 || index % showEveryNthLabel === 0;
                const isSelected = selectedDayKey === point.key;
                return (
                  <button
                    key={point.key}
                    type="button"
                    className={`ad-chart__col ${point.revenue > 0 ? 'has-value' : ''} ${isSelected ? 'is-selected' : ''}`}
                    title={`${point.label}: ${formatCurrency(point.revenue)}`}
                    aria-pressed={isSelected}
                    onClick={() => setSelectedDayKey((prev) => (prev === point.key ? null : point.key))}
                  >
                    <span className="ad-chart__bar-wrap">
                      {point.revenue > 0 && (
                        <span className="ad-chart__tip">{formatCurrency(point.revenue)}</span>
                      )}
                      <span className="ad-chart__bar" style={{ height: `${heightPct}%` }} />
                    </span>
                    <small className={showLabel ? '' : 'is-hidden'}>{point.label}</small>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="admin-panel ad-side-panel">
          <div className="ad-completion-card">
            <div className="ad-completion-card__head">
              <div>
                <span><TrendingUp size={14} /> Tiến độ hoàn thành đơn</span>
                <small>
                  {statsAvailable ? `${stats.completedOrders || 0}/${stats.totalOrders || 0} đơn đã hoàn tất` : "Chưa tải được"}
                </small>
              </div>
              <strong>{statsAvailable ? `${completionRate}%` : "—"}</strong>
            </div>
            <div className="ad-completion-card__track">
              <div className="ad-completion-card__fill" style={{ width: `${completionRate}%` }} />
            </div>
          </div>

          <div className="ad-top-products">
            <div className="ad-top-products__head">
              <h3>Sản phẩm bán chạy</h3>
              <button type="button" onClick={() => onOpen('Sản phẩm')}>
                Tất cả <ArrowRight size={13} />
              </button>
            </div>

            {topProducts.length === 0 ? (
              <p className="ad-empty-inline">{data.topProducts == null ? "Chưa tải được sản phẩm bán chạy." : "Chưa có dữ liệu sản phẩm bán chạy."}</p>
            ) : (
              <div className="ad-top-products__list">
                {topProducts.slice(0, 5).map((product, index) => (
                  <button
                    key={product.id}
                    type="button"
                    className="ad-top-product"
                    onClick={() => onOpen('Sản phẩm')}
                  >
                    <span className={`ad-top-product__rank ${index === 0 ? 'is-top' : ''}`}>
                      {index + 1}
                    </span>
                    <img src={assetUrl(product.logo)} alt="" />
                    <div className="ad-top-product__info">
                      <strong title={product.name}>{product.name}</strong>
                      <small>{product.shortDescription || 'Dịch vụ số'}</small>
                    </div>
                    <span className="ad-top-product__sold">{product.soldCount || 0} đã bán</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Tier 3: Full-Width Recent Orders Table */}
      <section className="admin-panel ad-recent-panel">
        <div className="admin-panel__head ad-panel-head">
          <div>
            <h2>Đơn hàng mới nhất</h2>
            <p>Hiển thị {recentOrders.length} giao dịch gần đây nhất.</p>
          </div>
          <button type="button" className="ad-link-btn" onClick={() => onOpen('Đơn hàng')}>
            Quản lý đơn hàng <ArrowRight size={14} />
          </button>
        </div>

        {recentOrders.length === 0 ? (
          <p className="ad-empty-inline">{data.recentOrders == null ? "Chưa tải được đơn hàng." : "Chưa có đơn hàng nào."}</p>
        ) : (
          <div className="ad-recent-table">
            <div className="ad-recent-table__head">
              <span>Mã đơn &amp; sản phẩm</span>
              <span>Khách hàng</span>
              <span>Tổng tiền</span>
              <span>Trạng thái</span>
              <span>Thời gian</span>
            </div>
            <div className="ad-recent-table__rows">
              {recentOrders.map((order) => {
                const dateObj = new Date(order.createdAt);
                const dateStr = Number.isNaN(dateObj.getTime())
                  ? '-'
                  : dateObj.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' });
                const timeStr = Number.isNaN(dateObj.getTime())
                  ? ''
                  : dateObj.toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' });

                return (
                  <article
                    key={order.id}
                    className="ad-recent-row"
                    role="button"
                    tabIndex={0}
                    onClick={() => onOpen('Đơn hàng')}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onOpen('Đơn hàng');
                      }
                    }}
                  >
                    <div className="ad-recent-row__order">
                      <strong title={order.orderCode}>{order.orderCode}</strong>
                      <small title={summarizeItems(order.items)}>
                        {summarizeItems(order.items)}
                      </small>
                    </div>
                    <div className="ad-recent-row__customer">
                      <strong title={order.customerName}>{order.customerName || 'Khách hàng'}</strong>
                      <small title={order.customerEmail}>{order.customerEmail || '-'}</small>
                    </div>
                    <b className="ad-recent-row__total">{formatCurrency(order.total)}</b>
                    <div>
                      <span className={getOrderBadgeClass(order.orderStatus)}>
                        {order.statusLabel}
                      </span>
                    </div>
                    <div className="ad-recent-row__time">
                      <span>{dateStr}</span>
                      <small>{timeStr}</small>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
