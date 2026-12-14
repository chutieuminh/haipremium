import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import '../../../styles/legacy/admin-3d.css';
import "../operations/operations.css";
import '../../../styles/themes/admin-shopify-slate.css';
import { Link } from "react-router-dom";
import { Activity, DatabaseBackup, Plug, AlertCircle, Bell, Layers, ChartNoAxesCombined, ChevronRight, ClipboardList, CreditCard, Globe, LayoutDashboard, LogOut, Menu, MonitorSmartphone, Package, Power, RefreshCw, Settings, ShieldCheck, ShoppingBag, Store, Tags, UsersRound, X } from 'lucide-react';
import Brand from "../../../shared/components/Brand";

import { Dashboard } from "../dashboard/Dashboard";
import { OrdersAdminCrud } from "../orders/Orders";
import { ProductsAdminCrud } from "../products/Products";
import { PackagesAdminCrud } from "../packages/Packages";
import { UsersAdminCrud } from "../users/Users";
import { CouponsAdmin } from "../coupons/Coupons";
import { SettingsWorkspace } from "../operations/SettingsWorkspace";
import { SettingsAdmin } from "../settings/Settings";
import { AnnouncementsAdmin } from "../announcements/Announcements";
import { SystemTools } from "../operations/SystemTools";
import { AdminsAdmin } from "../operations/Admins";
import { AuditLogPanel } from "../operations/AuditLogPanel";
import { ServicesAdmin } from "../operations/Services";
import { FinanceAdmin } from "../operations/Finance";
import { canAccessAdminTab, hasAdminPermission, isSuperAdminUser } from "../shared/permissions";

const opsNavGroups = [
  {
    group: "TỔNG QUAN",
    items: [
      [LayoutDashboard, "Tổng quan"],
      [ChartNoAxesCombined, "Báo cáo"],
    ],
  },
  {
    group: "VẬN HÀNH",
    items: [
      [ShoppingBag, "Đơn hàng"],
      [Layers, "Dịch vụ & gia hạn"],
    ],
  },
  {
    group: "SẢN PHẨM & ƯU ĐÃI",
    items: [
      [Package, "Sản phẩm"],
      [Tags, "Gói sản phẩm"],
      [CreditCard, "Mã giảm giá"],
    ],
  },
  {
    group: "KHÁCH HÀNG",
    items: [
      [UsersRound, "Khách hàng"],
    ],
  },
  {
    group: "CẤU HÌNH CỬA HÀNG",
    items: [[Bell, "Thông báo cửa hàng"], [Settings, "Cấu hình website"]],
  },
];

const systemNavGroups = [
  {
    group: "ĐẶC QUYỀN SUPER ADMIN",
    items: [
      [ShieldCheck, "Phân quyền"],
      [MonitorSmartphone, "Phiên đăng nhập"],
      [ClipboardList, "Nhật ký hoạt động"],
    ],
  },
  {
    group: "QUẢN LÝ HỆ THỐNG",
    items: [[Activity, "Tình trạng hệ thống"], [DatabaseBackup, "Sao lưu dữ liệu"], [Plug, "Tích hợp"], [Power, "Công tắc khẩn cấp"]],
  },
  {
    group: "TÀI KHOẢN QUẢN TRỊ",
    items: [[ShieldCheck, "Bảo mật"]],
  },
];

const subAdminNavGroups = [
  ...opsNavGroups,
  { group: "TÀI KHOẢN QUẢN TRỊ", items: [[ShieldCheck, "Bảo mật"]] },
];

const SYSTEM_TABS = new Set([
  "Tình trạng hệ thống", "Sao lưu dữ liệu", "Tích hợp",
  "Phân quyền",
  "Phiên đăng nhập",
  "Công tắc khẩn cấp",
  "Nhật ký hoạt động",
  "Bảo mật",
]);

const sectionMeta = {
  "Tình trạng hệ thống": "Kiểm tra hoạt động của backend, MySQL và lưu trữ.",
  "Sao lưu dữ liệu": "Tạo và quản lý bản sao lưu cơ sở dữ liệu được mã hóa.",
  "Tích hợp": "Kiểm tra cấu hình và kết nối các dịch vụ bên ngoài.",
  "Dịch vụ & gia hạn":"Theo dõi thời hạn, gia hạn và bảo hành theo từng khách hàng.",
  "Báo cáo":"Doanh thu, giá vốn, chi phí và lợi nhuận theo khoảng ngày.",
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
  "Cấu hình website":
    "Thiết lập thông tin thương hiệu, kênh liên hệ nhanh và chính sách cửa hàng.",
  "Thông báo cửa hàng": "Tạo, lên lịch và quản lý popup thông báo hiển thị cho khách truy cập.",
  "Bảo mật": "Quản lý mật khẩu và các phiên đăng nhập của tài khoản quản trị.",
  "Phân quyền":
    "Tạo mới, nâng cấp khách và phân quyền chi tiết 11 phân mục cho từng Admin phụ.",
  "Phiên đăng nhập":
    "Theo dõi thiết bị đang đăng nhập và thu hồi khẩn cấp phiên của Admin phụ.",
  "Công tắc khẩn cấp":
    "Kích hoạt chế độ bảo trì cửa hàng hoặc tạm khóa đăng ký tài khoản mới khi có sự cố.",
  "Nhật ký hoạt động":
    "Theo dõi chi tiết Admin nào đã thực hiện thao tác gì, vào lúc nào và dữ liệu nào đã thay đổi.",
};

const paginatedTabs = new Set([
  "Dịch vụ & gia hạn",
  "Đơn hàng",
  "Sản phẩm",
  "Khách hàng",
  "Gói sản phẩm",
  "Mã giảm giá",
]);

const mobileQuickTabs = [
  { key: "Tổng quan", shortLabel: "Tổng quan", Icon: LayoutDashboard },
  { key: "Đơn hàng", shortLabel: "Đơn hàng", Icon: ShoppingBag },
  { key: "Sản phẩm", shortLabel: "Sản phẩm", Icon: Package },
];

import { useAdminPage } from './useAdminPage.js';
export default function AdminPage() {
  const { alerts, refreshAlerts, refreshSignal, handleManualRefresh, serverMeta, serverLoading, setServerPage, setServerQuery, serverPaged, active, sidebarOpen, setSidebarOpen, sidebarCollapsed, dashboard, loading, products, packages, categories, total, pill, navRef, user, notify, reloadCatalog, reloadContent, loadError, toggleMenu, loadBase, load, data, signOut, choose } = useAdminPage();
  const pendingOrdersCount = (alerts ? alerts.pending + alerts.processing : dashboard?.stats?.pendingOrders) || 0;
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [sectionLoading, setSectionLoading] = useState(false);
  const alertsRef = useRef(null);
  const handleSectionLoadingChange = useCallback((busy) => setSectionLoading(Boolean(busy)), []);

  useEffect(() => {
    setSectionLoading(false);
  }, [active]);

  useEffect(() => {
    if (!alertsOpen) return undefined;
    const onPointerDown = (event) => {
      if (alertsRef.current && !alertsRef.current.contains(event.target)) {
        setAlertsOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") setAlertsOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [alertsOpen]);

  const isSuper = isSuperAdminUser(user);
  const [sidebarMode, setSidebarMode] = useState(() => (SYSTEM_TABS.has(active) ? "system" : "ops"));

  useEffect(() => {
    if (!isSuper) return;
    setSidebarMode(SYSTEM_TABS.has(active) ? "system" : "ops");
  }, [active, isSuper]);

  const handleModeSwitch = (nextMode) => {
    setSidebarMode(nextMode);
    if (window.innerWidth <= 960) return;
    if (nextMode === "system" && !SYSTEM_TABS.has(active)) {
      choose("Phân quyền");
    } else if (nextMode === "ops" && SYSTEM_TABS.has(active)) {
      choose("Tổng quan");
    }
  };

  const activeSourceGroups = isSuper
    ? (sidebarMode === "system" ? systemNavGroups : opsNavGroups)
    : subAdminNavGroups;

  const visibleNavGroups = activeSourceGroups
    .map((section) => ({
      ...section,
      items: section.items.filter(([, label]) => canAccessAdminTab(user, label)),
    }))
    .filter((section) => section.items.length > 0);
  const visibleMobileQuickTabs = mobileQuickTabs.filter((item) => canAccessAdminTab(user, item.key));
  const visibleMobileQuickKeys = new Set(visibleMobileQuickTabs.map((item) => item.key));
  const alertRows = alerts
    ? [
      hasAdminPermission(user, "orders") && ["Đơn chờ xác nhận", alerts.pending, "Đơn hàng"],
      hasAdminPermission(user, "orders") && ["Đơn chờ bàn giao", alerts.processing, "Đơn hàng"],
      hasAdminPermission(user, "services") && ["Sắp hết hạn", alerts.services.expiring, "Dịch vụ & gia hạn"],
      hasAdminPermission(user, "services") && ["Chờ gia hạn", alerts.renewals, "Dịch vụ & gia hạn"],
      hasAdminPermission(user, "orders") && ["Telegram chờ gửi lại", alerts.telegram, "Đơn hàng"],
    ].filter(Boolean)
    : [];
  const roleLabel = isSuperAdminUser(user) ? "Super Admin" : "Admin phụ";
  return (
    <div
      className={`admin-shell admin-console ${sidebarCollapsed ? "is-collapsed" : ""}`}
    >
      <aside className={`admin-sidebar ${sidebarOpen ? "is-open" : ""}`}>
        <div className="admin-sidebar__brand">
          <Brand compact />
          <span className="admin-console-badge">{isSuper ? "SUPER" : "ADMIN"}</span>
          <button
            type="button"
            className="admin-sidebar__close"
            aria-label="Đóng menu quản trị"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        {isSuper && (
          <div className="admin-mode-switcher" role="tablist" aria-label="Chế độ thanh điều hướng">
            <button
              type="button"
              role="tab"
              aria-selected={sidebarMode === "ops"}
              title="Chế độ Vận hành cửa hàng"
              className={sidebarMode === "ops" ? "is-active" : ""}
              onClick={() => handleModeSwitch("ops")}
            >
              <Store size={14} />
              <span>Vận hành</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sidebarMode === "system"}
              title="Chế độ Hệ thống Super Admin"
              className={sidebarMode === "system" ? "is-active is-system" : ""}
              onClick={() => handleModeSwitch("system")}
            >
              <ShieldCheck size={14} />
              <span>Hệ thống</span>
            </button>
          </div>
        )}

        <nav ref={navRef} className={pill.ready && (!isSuper || (sidebarMode === "system") === SYSTEM_TABS.has(active)) ? "has-pill" : ""}>
          {pill.ready && (!isSuper || (sidebarMode === "system") === SYSTEM_TABS.has(active)) && (
            <span
              className="admin-nav-pill"
              aria-hidden="true"
              style={{
                transform: `translateY(${pill.top}px)`,
                height: `${pill.height}px`,
              }}
            />
          )}
          {visibleNavGroups.map((section) => (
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
                    pendingOrdersCount > 0 && (
                      <b
                        key={pendingOrdersCount}
                        className="admin-pending-badge"
                        aria-label={`${pendingOrdersCount} đơn chờ xác nhận`}
                      >
                        {pendingOrdersCount}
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
              <small>{roleLabel} · {user?.email || "Admin Console"}</small>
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
              <span className="admin-breadcrumb__root">Admin</span>
              {isSuper && SYSTEM_TABS.has(active) && (
                <>
                  <ChevronRight size={13} />
                  <span className="admin-breadcrumb__root">Hệ thống</span>
                </>
              )}
              <ChevronRight size={13} />
              <strong>{active}</strong>
            </div>
          </div>

          <div className="admin-header__actions">
            <div ref={alertsRef} className="hp-admin-alerts">
              <button
                type="button"
                className="admin-toggle-btn pressable"
                aria-label="Thông báo admin"
                aria-expanded={alertsOpen}
                onClick={() => setAlertsOpen((v) => !v)}
              >
                <Bell size={19} />
                {alertRows.some((r) => r[1] > 0) && <i />}
              </button>
              {alertsOpen && (
                <div className="hp-admin-alert-pop">
                  <strong>Công việc cần xử lý</strong>
                  {!alerts && <small className="hp-admin-muted">Chưa tải được dữ liệu.</small>}
                  {alertRows.map(([label, count, target]) => (
                    <button
                      type="button"
                      key={label}
                      onClick={() => {
                        setAlertsOpen(false);
                        choose(target);
                      }}
                    >
                      <span>{label}</span>
                      <b className={count > 0 ? "has-items" : ""}>{count}</b>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <Link
              to="/"
              className="admin-store-link pressable"
              aria-label="Chuyển sang giao diện cửa hàng"
              title="Chuyển sang giao diện cửa hàng"
            >
              <Store size={17} aria-hidden="true" />
              <span>Cửa hàng</span>
            </Link>
            <div className="admin-header__user">
              <span className="admin-role-dot" aria-hidden="true" />
              <div>
                <strong>{user?.fullName || "Quản trị viên"}</strong>
                <small>{roleLabel} · {user?.email || "Admin Console"}</small>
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
              onClick={handleManualRefresh}
              disabled={loading || serverLoading || sectionLoading}
            >
              <RefreshCw size={14} className={loading || serverLoading || sectionLoading ? "is-spinning" : ""} aria-hidden="true" />
              <span>{loading || serverLoading || sectionLoading ? "Đang tải..." : "Làm mới"}</span>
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
                className="button button--primary"
                onClick={load}
              >
                Thử lại
              </button>
            </div>
          ) : active === "Tổng quan" ? (
            <Dashboard data={dashboard} onOpen={choose} canViewFinance={hasAdminPermission(user, "finance")} />
          ) : (
            <AdminSection
              active={active}
              user={user}
              data={data}
              refreshSignal={refreshSignal}
              onLoadingChange={handleSectionLoadingChange}
              serverMeta={serverPaged ? serverMeta : null}
              serverLoading={serverLoading}
              setServerPage={setServerPage}
              setServerQuery={serverPaged ? setServerQuery : null}
              reload={async () => {
                await Promise.all([load(), refreshAlerts()]);
                await Promise.all([reloadCatalog(), reloadContent()]);
              }}
              reloadContent={reloadContent}
              notify={notify}
              products={products}
              packages={packages}
              categories={categories}
              refreshBase={loadBase}
            />
          )}


        </div>
      </main>

      <nav className="admin-mobile-nav" aria-label="Điều hướng nhanh quản trị">
        {visibleMobileQuickTabs.map(({ key, shortLabel, Icon }) => {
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
          className={`admin-mobile-nav__item ${!visibleMobileQuickKeys.has(active) || sidebarOpen ? "is-active" : ""}`}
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
    case "Cấu hình website":
      return hasAdminPermission(props.user, "settings") ? <SettingsAdmin {...props} /> : null;
    case "Thông báo cửa hàng":
      return hasAdminPermission(props.user, "settings") ? <AnnouncementsAdmin {...props} /> : null;
    case "Bảo mật":
      return <SettingsWorkspace {...props} />;
    case "Tình trạng hệ thống": return <SystemTools mode="health" {...props} />;
    case "Sao lưu dữ liệu": return <SystemTools mode="backups" {...props} />;
    case "Tích hợp": return <SystemTools mode="integrations" {...props} />;
    case "Phân quyền":
      return (
        <AdminsAdmin
          forcedSection="admins"
          notify={props.notify}
          refreshSignal={props.refreshSignal}
          onLoadingChange={props.onLoadingChange}
          currentUser={props.user}
          reloadContent={props.reloadContent}
        />
      );
    case "Phiên đăng nhập":
      return (
        <AdminsAdmin
          forcedSection="sessions"
          notify={props.notify}
          refreshSignal={props.refreshSignal}
          onLoadingChange={props.onLoadingChange}
          currentUser={props.user}
          reloadContent={props.reloadContent}
        />
      );
    case "Công tắc khẩn cấp":
      return (
        <AdminsAdmin
          forcedSection="emergency"
          notify={props.notify}
          refreshSignal={props.refreshSignal}
          onLoadingChange={props.onLoadingChange}
          currentUser={props.user}
          reloadContent={props.reloadContent}
        />
      );
    case "Nhật ký hoạt động":
      return (
        <AuditLogPanel
          refreshSignal={props.refreshSignal}
          onLoadingChange={props.onLoadingChange}
          defaultScope="admin"
          compactHeader
        />
      );
    case "Dịch vụ & gia hạn": return <ServicesAdmin {...props}/>;
    case "Báo cáo": return <FinanceAdmin {...props}/>;
    default:
      return null;
  }
}
