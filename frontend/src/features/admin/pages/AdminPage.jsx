import { Fragment } from "react";
import '../../../styles/legacy/admin-3d.css';
import '../../../styles/themes/admin-shopify-slate.css';
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowUpRight,
  ChevronRight,
  CreditCard,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Package,
  RefreshCcw,
  Settings,
  Shield,
  ShoppingBag,
  Tags,
  UsersRound,
  X,
} from "lucide-react";
import Brand from "../../../shared/components/Brand";

import { Dashboard } from "../components/Dashboard";
import { OrdersAdminCrud } from "../components/Orders";
import { ProductsAdminCrud } from "../components/Products";
import { PackagesAdminCrud } from "../components/Packages";
import { UsersAdminCrud } from "../components/Users";
import { CouponsAdmin } from "../components/Coupons";
import { SupportAdmin } from "../components/Support";
import { SettingsAdmin } from "../components/Settings";

const adminNavGroups = [
  {
    group: "TỔNG QUAN",
    items: [[LayoutDashboard, "Tổng quan"]],
  },
  {
    group: "KINH DOANH & KHO",
    items: [
      [ShoppingBag, "Đơn hàng"],
      [Package, "Sản phẩm"],
      [Tags, "Gói sản phẩm"],
      [CreditCard, "Mã giảm giá"],
    ],
  },
  {
    group: "KHÁCH HÀNG & HỆ THỐNG",
    items: [
      [UsersRound, "Khách hàng"],
      [MessageSquareText, "Yêu cầu hỗ trợ"],
      [Settings, "Cài đặt"],
    ],
  },
];

const sectionMeta = {
  "Tổng quan":
    "Theo dõi doanh thu, tiến độ đơn hàng và sản phẩm bán chạy theo thời gian thực.",
  "Đơn hàng":
    "Duyệt đơn, bàn giao tài khoản và kiểm soát trạng thái giao dịch.",
  "Sản phẩm":
    "Quản lý danh mục dịch vụ số, hình ảnh, giá bán và hiển thị cửa hàng.",
  "Gói sản phẩm": "Cấu hình thời hạn, loại tài khoản, bảo hành và gói combo.",
  "Mã giảm giá":
    "Tạo và kiểm soát điều kiện áp dụng, lượt dùng và thời hạn voucher.",
  "Khách hàng":
    "Quản lý tài khoản khách hàng, thông tin liên hệ và trạng thái hoạt động.",
  "Yêu cầu hỗ trợ":
    "Tiếp nhận phiếu bảo hành, xem ảnh đính kèm và gửi phản hồi cho khách.",
  "Cài đặt":
    "Thiết lập thông tin thương hiệu, kênh liên hệ nhanh và chính sách cửa hàng.",
};

const paginatedTabs = new Set([
  "Đơn hàng",
  "Sản phẩm",
  "Khách hàng",
  "Gói sản phẩm",
  "Mã giảm giá",
  "Yêu cầu hỗ trợ",
]);

const mobileQuickTabs = [
  { key: "Tổng quan", shortLabel: "Tổng quan", Icon: LayoutDashboard },
  { key: "Đơn hàng", shortLabel: "Đơn hàng", Icon: ShoppingBag },
  { key: "Sản phẩm", shortLabel: "Sản phẩm", Icon: Package },
  { key: "Yêu cầu hỗ trợ", shortLabel: "Hỗ trợ", Icon: MessageSquareText },
];

const mobileQuickKeys = new Set(mobileQuickTabs.map((item) => item.key));

import { useAdminPage } from './useAdminPage.js';
export default function AdminPage() {
  const { active, sidebarOpen, setSidebarOpen, sidebarCollapsed, dashboard, loading, products, packages, page, setPage, pageCount, total, pill, navRef, user, notify, reloadCatalog, reloadContent, loadError, toggleMenu, loadBase, load, data, signOut, choose } = useAdminPage();
  const pendingOrdersCount = dashboard?.stats?.pendingOrders || 0;
  return (
    <div
      className={`admin-shell admin-console ${sidebarCollapsed ? "is-collapsed" : ""}`}
    >
      <aside className={`admin-sidebar ${sidebarOpen ? "is-open" : ""}`}>
        <div className="admin-sidebar__brand">
          <Brand compact />
          <span className="admin-console-badge">CONSOLE</span>
          <button
            type="button"
            className="admin-sidebar__close"
            aria-label="Đóng menu quản trị"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        <nav ref={navRef} className={pill.ready ? "has-pill" : ""}>
          {pill.ready && (
            <span
              className="admin-nav-pill"
              aria-hidden="true"
              style={{
                transform: `translateY(${pill.top}px)`,
                height: `${pill.height}px`,
              }}
            />
          )}
          {adminNavGroups.map((section) => (
            <Fragment key={section.group}>
              <small>{section.group}</small>
              {section.items.map(([Icon, label]) => (
                <button
                  key={label}
                  type="button"
                  title={label}
                  className={active === label ? "active" : ""}
                  onClick={() => choose(label)}
                >
                  <Icon size={17} />
                  <span>{label}</span>
                  {label === "Đơn hàng" &&
                    dashboard?.stats?.pendingOrders > 0 && (
                      <b
                        key={dashboard.stats.pendingOrders}
                        className="admin-pending-badge"
                        aria-label={`${dashboard.stats.pendingOrders} đơn chờ xác nhận`}
                      >
                        {dashboard.stats.pendingOrders}
                      </b>
                    )}
                </button>
              ))}
            </Fragment>
          ))}
        </nav>

        <div className="admin-sidebar__foot">
          <div className="admin-sidebar__user-card">
            <span className="admin-role-dot" aria-hidden="true" />
            <div>
              <strong>{user?.fullName || "Quản trị viên"}</strong>
              <small>{user?.email || "Admin Console"}</small>
            </div>
          </div>
          <Link to="/" title="Mở trang cửa hàng" onClick={() => setSidebarOpen(false)}>
            <Globe size={16} />
            <span>Trang cửa hàng</span>
          </Link>
          <button
            type="button"
            className="admin-sidebar__logout"
            title="Đăng xuất"
            onClick={signOut}
          >
            <LogOut size={16} />
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>

      {sidebarOpen && (
        <div className="admin-backdrop" onClick={() => setSidebarOpen(false)} />
      )}

      <main className="admin-main">
        <header className="admin-header">
          <div className="admin-header__left">
            <button
              type="button"
              className="admin-toggle-btn pressable"
              aria-label={
                sidebarCollapsed
                  ? "Mở rộng menu quản trị"
                  : "Thu gọn menu quản trị"
              }
              title={
                sidebarCollapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"
              }
              onClick={toggleMenu}
            >
              <Menu size={18} />
            </button>

            <div className="admin-mobile-title" aria-hidden="true">
              <span>Admin</span>
              <strong>{active}</strong>
            </div>

            <div className="admin-breadcrumb" aria-label="Vị trí hiện tại">
              <span className="admin-breadcrumb__root">
                <Shield size={13} /> Admin
              </span>
              <ChevronRight size={13} />
              <strong>{active}</strong>
            </div>
          </div>

          <div className="admin-header__actions">
            <Link
              to="/"
              className="admin-store-link"
              title="Chuyển sang giao diện cửa hàng"
            >
              <span>Cửa hàng</span>
              <ArrowUpRight size={14} />
            </Link>
            <div className="admin-header__user">
              <span className="admin-role-dot" aria-hidden="true" />
              <div>
                <strong>{user?.fullName || "Quản trị viên"}</strong>
                <small>{user?.email || "Admin Console"}</small>
              </div>
            </div>
          </div>
        </header>

        <div key={active} className="admin-content hp-depth-enter">
          <div className="admin-page-heading">
            <div className="admin-page-heading__copy">
              <div className="admin-page-heading__title-row">
                <h1>{active}</h1>
                {paginatedTabs.has(active) && !loading && (
                  <span className="admin-count-badge">{total} bản ghi</span>
                )}
              </div>
              <p>{sectionMeta[active]}</p>
            </div>
            <button
              type="button"
              className="admin-refresh-btn pressable"
              onClick={load}
              disabled={loading}
            >
              <RefreshCcw size={14} className={loading ? "is-spinning" : ""} />
              <span>{loading ? "Đang tải..." : "Làm mới"}</span>
            </button>
          </div>

          {loading ? (
            <div
              className="admin-loading-skeleton"
              role="status"
              aria-label="Đang tải dữ liệu"
            >
              <div className="admin-skel-kpis">
                <span />
                <span />
                <span />
                <span />
              </div>
              <div className="admin-skel-panel">
                <span className="admin-skel-line is-short" />
                <span className="admin-skel-line" />
                <span className="admin-skel-line" />
                <span className="admin-skel-line is-mid" />
              </div>
            </div>
          ) : loadError ? (
            <div role="alert" className="admin-error-card">
              <AlertCircle size={20} />
              <div>
                <strong>Không thể tải dữ liệu</strong>
                <p>{loadError}</p>
              </div>
              <button
                type="button"
                className="ao-foot-btn ao-foot-btn--primary"
                onClick={load}
              >
                Thử lại
              </button>
            </div>
          ) : active === "Tổng quan" ? (
            <Dashboard data={dashboard} onOpen={choose} />
          ) : (
            <AdminSection
              active={active}
              data={data}
              reload={async () => {
                await load();
                await Promise.all([reloadCatalog(), reloadContent()]);
              }}
              notify={notify}
              products={products}
              packages={packages}
              refreshBase={loadBase}
            />
          )}

          {!loading &&
            !loadError &&
            paginatedTabs.has(active) &&
            pageCount > 1 && (
              <div className="pagination">
                <button
                  type="button"
                  className="pressable"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Trước
                </button>
                <span>
                  Trang {page}/{pageCount} · {total} kết quả
                </span>
                <button
                  type="button"
                  className="pressable"
                  disabled={page >= pageCount}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Sau
                </button>
              </div>
            )}
        </div>
      </main>

      <nav className="admin-mobile-nav" aria-label="Điều hướng nhanh quản trị">
        {mobileQuickTabs.map(({ key, shortLabel, Icon }) => {
          const isActive = active === key;
          return (
            <button
              key={key}
              type="button"
              className={`admin-mobile-nav__item ${isActive ? "is-active" : ""}`}
              aria-current={isActive ? "page" : undefined}
              onClick={() => choose(key)}
            >
              <span className="admin-mobile-nav__icon">
                <Icon size={19} />
                {key === "Đơn hàng" && pendingOrdersCount > 0 && (
                  <b className="admin-mobile-nav__badge">
                    {pendingOrdersCount > 99 ? "99+" : pendingOrdersCount}
                  </b>
                )}
              </span>
              <span>{shortLabel}</span>
            </button>
          );
        })}
        <button
          type="button"
          className={`admin-mobile-nav__item ${!mobileQuickKeys.has(active) || sidebarOpen ? "is-active" : ""}`}
          aria-expanded={sidebarOpen}
          onClick={() => setSidebarOpen((open) => !open)}
        >
          <span className="admin-mobile-nav__icon">
            <Menu size={19} />
          </span>
          <span>Danh mục</span>
        </button>
      </nav>
    </div>
  );
}

function AdminSection(props) {
  switch (props.active) {
    case "Đơn hàng":
      return <OrdersAdminCrud {...props} />;
    case "Sản phẩm":
      return <ProductsAdminCrud {...props} />;
    case "Gói sản phẩm":
      return <PackagesAdminCrud {...props} />;
    case "Khách hàng":
      return <UsersAdminCrud {...props} />;
    case "Mã giảm giá":
      return <CouponsAdmin {...props} />;
    case "Yêu cầu hỗ trợ":
      return <SupportAdmin {...props} />;
    case "Cài đặt":
      return <SettingsAdmin {...props} />;
    default:
      return null;
  }
}
