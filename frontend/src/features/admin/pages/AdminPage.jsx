import { Fragment } from "react";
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
  Search,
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

import { useAdminPage } from './useAdminPage.js';
export default function AdminPage() {
  const { active, sidebarOpen, setSidebarOpen, sidebarCollapsed, dashboard, loading, query, setQuery, products, packages, page, setPage, pageCount, total, pill, navRef, user, notify, reloadCatalog, reloadContent, loadError, toggleMenu, loadBase, load, filtered, signOut, choose } = useAdminPage();
  return (
    <div
      className={`admin-shell admin-console ${sidebarCollapsed ? "is-collapsed" : ""}`}
    >
      <aside className={`admin-sidebar ${sidebarOpen ? "is-open" : ""}`}>
        <div className="admin-sidebar__brand">
          <Brand compact />
          <span className="admin-console-badge">CONSOLE</span>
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
          <Link to="/" title="Mở trang cửa hàng">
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

            <div className="admin-breadcrumb" aria-label="Vị trí hiện tại">
              <span className="admin-breadcrumb__root">
                <Shield size={13} /> Admin
              </span>
              <ChevronRight size={13} />
              <strong>{active}</strong>
            </div>
          </div>

          <div className="admin-search">
            <Search size={15} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={`Tìm kiếm trong ${active.toLowerCase()}...`}
              aria-label="Tìm kiếm quản trị"
            />
            {query && (
              <button
                type="button"
                className="admin-search__clear"
                onClick={() => setQuery("")}
                aria-label="Xóa tìm kiếm"
              >
                <X size={14} />
              </button>
            )}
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
              data={filtered}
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
