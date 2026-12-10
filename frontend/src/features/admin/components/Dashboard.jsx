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

function summarizeOrderItems(items) {
  if (!Array.isArray(items) || items.length === 0) return 'Chưa có chi tiết gói';
  const first = items[0];
  const base = [first.productName, first.packageName].filter(Boolean).join(' · ');
  const qty = Number(first.quantity || 1) > 1 ? ` ×${first.quantity}` : '';
  const extra = items.length > 1 ? ` (+${items.length - 1} gói)` : '';
  return `${base || 'Sản phẩm'}${qty}${extra}`;
}

function getStatusClass(status) {
  if (status === 'completed') return 'status-badge status-badge--completed';
  if (status === 'cancelled' || status === 'refunded') return 'status-badge status-badge--cancelled';
  if (status === 'pending' || status === 'pending_payment' || status === 'payment_review') {
    return 'status-badge status-badge--pending';
  }
  return 'status-badge status-badge--processing';
}

export function Dashboard({ data, onOpen }) {
  const [rangeDays, setRangeDays] = useState(7);
  const [selectedDayKey, setSelectedDayKey] = useState(null);

  const stats = data?.stats || {};
  const recentOrders = data?.recentOrders || [];
  const topProducts = data?.topProducts || [];

  const series = useMemo(
    () => buildRevenueSeries(data?.revenueChart || [], rangeDays),
    [data?.revenueChart, rangeDays],
  );

  if (!data) return null;

  const selectedPoint = series.find((item) => item.key === selectedDayKey) || null;

  const rangeTotal = series.reduce((sum, item) => sum + item.revenue, 0);
  const maxRevenue = Math.max(...series.map((item) => item.revenue), 1);
  const completionRate = stats.totalOrders
    ? Math.round(((stats.completedOrders || 0) / stats.totalOrders) * 100)
    : 0;

  const kpiCards = [
    {
      label: 'Doanh thu tháng',
      value: formatCurrency(stats.monthRevenue),
      sub: `Hôm nay: ${formatCurrency(stats.todayRevenue)}`,
      tone: 'emerald',
      icon: BarChart3,
      target: 'Đơn hàng',
    },
    {
      label: 'Tổng đơn hàng',
      value: stats.totalOrders || 0,
      sub: `+${stats.todayOrders || 0} đơn hôm nay`,
      tone: 'brand',
      icon: ShoppingBag,
      target: 'Đơn hàng',
    },
    {
      label: 'Đơn cần xử lý',
      value: stats.pendingOrders || 0,
      sub: (stats.pendingOrders || 0) > 0 ? 'Chờ xác nhận & bàn giao' : 'Đã xử lý hết',
      tone: (stats.pendingOrders || 0) > 0 ? 'amber' : 'emerald',
      icon: Clock3,
      target: 'Đơn hàng',
    },
    {
      label: 'Khách hàng',
      value: stats.customers || 0,
      sub: `+${stats.newCustomers || 0} đăng ký hôm nay`,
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
          <span>Hệ thống đang hoạt động bình thường</span>
        </div>
        <div className="ad-quick-bar__links">
          <button type="button" onClick={() => onOpen('Đơn hàng')}>
            <ShoppingBag size={14} /> Đơn hàng
          </button>
          <button type="button" onClick={() => onOpen('Sản phẩm')}>
            <Package size={14} /> Sản phẩm
          </button>
          <button type="button" onClick={() => onOpen('Yêu cầu hỗ trợ')}>
            <MessageSquareText size={14} /> Hỗ trợ
          </button>
        </div>
      </div>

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

      {/* Tier 2: Revenue Chart + Completion Rate & Top Products */}
      <div className="ad-analytics-grid">
        <section className="admin-panel ad-chart-panel">
          <div className="admin-panel__head ad-panel-head">
            <div>
              <h2>Doanh thu {rangeDays} ngày gần đây</h2>
              <p>
                Tổng thực thu: <strong>{formatCurrency(rangeTotal)}</strong> (chỉ tính đơn hoàn thành)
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
                  {stats.completedOrders || 0}/{stats.totalOrders || 0} đơn đã hoàn tất
                </small>
              </div>
              <strong>{completionRate}%</strong>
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
              <p className="ad-empty-inline">Chưa có dữ liệu sản phẩm bán chạy.</p>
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
          <p className="ad-empty-inline">Chưa có đơn hàng nào.</p>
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
                  : dateObj.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
                const timeStr = Number.isNaN(dateObj.getTime())
                  ? ''
                  : dateObj.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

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
                      <small title={summarizeOrderItems(order.items)}>
                        {summarizeOrderItems(order.items)}
                      </small>
                    </div>
                    <div className="ad-recent-row__customer">
                      <strong title={order.customerName}>{order.customerName || 'Khách hàng'}</strong>
                      <small title={order.customerEmail}>{order.customerEmail || '-'}</small>
                    </div>
                    <b className="ad-recent-row__total">{formatCurrency(order.total)}</b>
                    <div>
                      <span className={getStatusClass(order.orderStatus)}>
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
