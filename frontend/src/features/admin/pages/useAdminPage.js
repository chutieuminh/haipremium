import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { api, getAllPages } from "../../../services/api/client";
import { useAuth } from "../../auth/AuthContext";
import { useNotify } from "../../checkout/StoreContext";
import { useCatalog } from "../../catalog/CatalogContext";
import { canAccessAdminTab, getFirstAllowedTab } from "../shared/permissions";

const endpointMap = {
  "Dịch vụ & gia hạn": "/admin/services",
  "Báo cáo": "/admin/finance",
  "Đơn hàng": "/admin/orders",
  "Sản phẩm": "/admin/products",
  "Gói sản phẩm": "/admin/packages",
  "Khách hàng": "/admin/users",
  "Mã giảm giá": "/admin/coupons",
  "Cấu hình website": "/admin/settings",
};

const tabSlugToLabel = {
  dashboard: "Tổng quan",
  orders: "Đơn hàng",
  services: "Dịch vụ & gia hạn",
  finance: "Báo cáo",
  products: "Sản phẩm",
  packages: "Gói sản phẩm",
  coupons: "Mã giảm giá",
  users: "Khách hàng",
  settings: "Cấu hình website",
  announcements: "Thông báo cửa hàng",
  security: "Bảo mật",
  "system-health": "Tình trạng hệ thống",
  "system-backups": "Sao lưu dữ liệu",
  "system-integrations": "Tích hợp",
  "super-admins": "Phân quyền",
  "super-sessions": "Phiên đăng nhập",
  "super-emergency": "Công tắc khẩn cấp",
  "super-audit": "Nhật ký hoạt động",
};

const labelToTabSlug = Object.fromEntries(
  Object.entries(tabSlugToLabel).map(([slug, label]) => [label, slug]),
);

const legacySuperSectionToLabel = {
  admins: "Phân quyền",
  sessions: "Phiên đăng nhập",
  emergency: "Công tắc khẩn cấp",
  audit: "Nhật ký hoạt động",
};

const SELF_FETCHING_TABS = new Set([
  "Tình trạng hệ thống", "Sao lưu dữ liệu", "Tích hợp",
  "Bảo mật",
  "Báo cáo",
  "Phân quyền",
  "Phiên đăng nhập",
  "Công tắc khẩn cấp",
  "Nhật ký hoạt động",
  "Thông báo cửa hàng",
]);

const resolveRequestedTabLabel = (params) => {
  const slug = params.get("tab");
  if (slug === "super-admin") {
    return legacySuperSectionToLabel[params.get("section")] || "Phân quyền";
  }
  return tabSlugToLabel[slug] || "Tổng quan";
};

const paginatedTabs = new Set([
  "Dịch vụ & gia hạn",
  "Đơn hàng",
  "Sản phẩm",
  "Khách hàng",
  "Gói sản phẩm",
  "Mã giảm giá",
]);

const serverPagedTabs = paginatedTabs;
const defaultSort = (active) => ({
  "Dịch vụ & gia hạn": "expiry",
  "Sản phẩm": "sold",
  "Gói sản phẩm": "product",
}[active] || "newest");
const initialFilter = (active) => ({ status: "all", sort: defaultSort(active), page: 1, q: "", productId: "all" });

export function useAdminPage() {
  const { user, logout } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const resolveAllowedTab = useCallback((requestedLabel) => {
    if (requestedLabel && canAccessAdminTab(user, requestedLabel)) return requestedLabel;
    if (requestedLabel === "Cấu hình website" && canAccessAdminTab(user, "Bảo mật")) return "Bảo mật";
    return getFirstAllowedTab(user);
  }, [user]);
  const initialActive = resolveAllowedTab(resolveRequestedTabLabel(searchParams));
  const [active, setActive] = useState(initialActive);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem("hp_admin_collapsed") === "1";
    } catch {
      return false;
    }
  });
  const [dashboard, setDashboard] = useState(null);
  const [alerts, setAlerts] = useState(null);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [products, setProducts] = useState([]);
  const [packages, setPackages] = useState([]);
  const [categories, setCategories] = useState([]);
  const [total, setTotal] = useState(0);
  const [serverFilter, setServerFilter] = useState(() => initialFilter(initialActive));
  const [serverMeta, setServerMeta] = useState(null);
  const [serverLoading, setServerLoading] = useState(false);
  const setServerQuery = useCallback(
    (status, sort, q = "", productId = "all") => setServerFilter((f) => (
      f.status === status && f.sort === sort && f.q === q && f.productId === productId
        ? f
        : { status, sort, q, productId, page: 1 }
    )),
    [],
  );
  const setServerPage = useCallback((page) => setServerFilter((f) => ({ ...f, page })), []);
  const loadedActive = useRef(null);
  const [pill, setPill] = useState({ top: 0, height: 0, ready: false });

  const navRef = useRef(null);
  const baseRequest = useRef(0);
  const requestId = useRef(0);
  const activeRef = useRef(active);
  activeRef.current = active;

  const notify = useNotify();
  const { reload: reloadCatalog, reloadContent } = useCatalog();
  const [loadError, setLoadError] = useState("");
  const navigate = useNavigate();

  const refreshAlerts = useCallback(async () => {
    try {
      const payload = await api.get("/admin/alerts", { auth: true });
      setAlerts(payload.data);
    } catch {
      /* ignore background alert refresh failures */
    }
  }, []);

  useEffect(() => {
    let live = true;
    const poll = () => {
      if (!document.hidden) {
        api.get("/admin/alerts", { auth: true })
          .then((p) => { if (live) setAlerts(p.data); })
          .catch(() => {});
      }
    };
    poll();
    const timer = setInterval(poll, 30000);
    window.addEventListener("focus", poll);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", poll);
    };
  }, []);

  useEffect(() => {
    const requested = resolveRequestedTabLabel(searchParams);
    const resolved = resolveAllowedTab(requested);
    if (resolved !== activeRef.current) {
      ++requestId.current;
      setLoading(!SELF_FETCHING_TABS.has(resolved));
      setData([]);
      setServerMeta(null);
      setServerFilter(initialFilter(resolved));
      loadedActive.current = null;
      setActive(resolved);
    }
  }, [searchParams, resolveAllowedTab, user]);

  const toggleMenu = () => {
    if (window.innerWidth <= 960) {
      setSidebarOpen((open) => !open);
    } else {
      setSidebarCollapsed((prev) => {
        const next = !prev;
        try {
          localStorage.setItem("hp_admin_collapsed", next ? "1" : "0");
        } catch {
          /* ignore */
        }
        return next;
      });
    }
  };

  useEffect(() => {
    if (!sidebarOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    if (window.innerWidth <= 960) {
      document.body.style.overflow = "hidden";
    }
    const onKeyDown = (event) => {
      if (event.key === "Escape") setSidebarOpen(false);
    };
    const onResize = () => {
      if (window.innerWidth > 960) setSidebarOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
    };
  }, [sidebarOpen]);

  useEffect(() => {
    const measure = () => {
      const navEl = navRef.current;
      if (!navEl) return;
      const activeEl = navEl.querySelector("button.active");
      if (!activeEl) {
        setPill((prev) => (prev.ready ? { ...prev, ready: false } : prev));
        return;
      }
      setPill({
        top: activeEl.offsetTop,
        height: activeEl.offsetHeight,
        ready: true,
      });
    };
    const raf = requestAnimationFrame(measure);
    const timer = setTimeout(measure, 300);
    window.addEventListener("resize", measure);
    return () => {
      if (window.cancelAnimationFrame) window.cancelAnimationFrame(raf);
      clearTimeout(timer);
      window.removeEventListener("resize", measure);
    };
  }, [active, sidebarOpen, sidebarCollapsed]);

  const loadBase = async () => {
    const id = ++baseRequest.current;
    try {
      const jobs = [];
      if (active === "Sản phẩm") {
        jobs.push(
          api.get("/admin/categories", { auth: true }).then((p) => {
            if (id === baseRequest.current) setCategories(p.data || []);
          }),
        );
      }
      if (active === "Gói sản phẩm") {
        jobs.push(
          getAllPages("/admin/products?limit=100", { auth: true }).then((p) => {
            if (id === baseRequest.current) setProducts(p.data);
          }),
        );
      }
      if (active === "Đơn hàng") {
        jobs.push(
          getAllPages("/admin/packages?limit=100", { auth: true }).then((p) => {
            if (id === baseRequest.current) {
              setPackages(p.data.filter((item) => item.isActive && item.product?.status !== "inactive"));
            }
          }),
        );
      }
      await Promise.all(jobs);
    } catch (error) {
      if (id === baseRequest.current) notify(error.message, "error");
    }
  };

  const load = async () => {
    if (active !== activeRef.current) return;
    const id = ++requestId.current;
    const current = active;
    const serverPaged = serverPagedTabs.has(active);
    if (serverPaged && loadedActive.current === active) setServerLoading(true);
    else if (!SELF_FETCHING_TABS.has(active)) setLoading(true);
    setLoadError("");
    try {
      if (active === "Tổng quan") {
        const payload = await api.get("/admin/dashboard", { auth: true });
        if (id === requestId.current && current === activeRef.current) {
          setDashboard(payload.data);
        }
      } else if (SELF_FETCHING_TABS.has(active)) {
        setData([]);
        setTotal(0);
        loadedActive.current = active;
      } else {
        let payload;
        if (serverPaged) {
          const params = new URLSearchParams({
            status: serverFilter.status,
            sort: serverFilter.sort,
            page: String(serverFilter.page),
            limit: "30",
            summary: "true",
          });
          if (serverFilter.q) params.set("q", serverFilter.q);
          if (active === "Gói sản phẩm" && serverFilter.productId && serverFilter.productId !== "all") {
            params.set("productId", serverFilter.productId);
          }
          payload = await api.get(`${endpointMap[active]}?${params}`, { auth: true });
        } else {
          payload = await api.get(endpointMap[active], { auth: true });
        }
        if (id !== requestId.current || current !== activeRef.current) return;
        setData(payload.data);
        setTotal(payload.pagination?.totalItems ?? payload.data.length ?? 0);
        loadedActive.current = active;
        if (serverPaged) {
          setServerMeta(payload.pagination);
          if (serverFilter.page > payload.pagination.totalPages) {
            setServerPage(payload.pagination.totalPages);
          }
        }
      }
    } catch (error) {
      if (id === requestId.current && current === activeRef.current) {
        if (error.status === 403) { setDashboard(null); setData([]); setServerMeta(null); }
        setLoadError(error.message);
      }
    } finally {
      if (id === requestId.current && current === activeRef.current) {
        setLoading(false);
        setServerLoading(false);
      }
    }
  };

  const handleManualRefresh = () => {
    setRefreshSignal((n) => n + 1);
    void refreshAlerts();
    void load();
  };

  useEffect(() => {
    loadBase();
  }, [active]);
  useEffect(() => {
    load();
  }, [active, serverFilter]);

  const signOut = async () => {
    navigate("/", { replace: true });
    const { remoteError } = await logout();
    if (remoteError) {
      notify("Đã đăng xuất trên trình duyệt này. Hệ thống sẽ thử kết thúc phiên trên máy chủ khi bạn mở lại trang.", "info");
    }
  };

  const choose = (label) => {
    setSidebarOpen(false);
    const resolved = resolveAllowedTab(label);
    if (resolved === active) return;
    ++requestId.current;
    setLoading(!SELF_FETCHING_TABS.has(resolved));
    setData([]);
    setServerMeta(null);
    setServerFilter(initialFilter(resolved));
    loadedActive.current = null;
    setActive(resolved);
    const slug = labelToTabSlug[resolved];
    setSearchParams(slug && slug !== "dashboard" ? { tab: slug } : {}, { replace: true });
  };

  return {
    alerts,
    refreshAlerts,
    refreshSignal,
    handleManualRefresh,
    serverMeta,
    serverLoading,
    setServerPage,
    setServerQuery,
    serverPaged: serverPagedTabs.has(active),
    active,
    sidebarOpen,
    setSidebarOpen,
    sidebarCollapsed,
    dashboard,
    loading,
    data,
    products,
    packages,
    categories,
    total,
    pill,
    navRef,
    user,
    notify,
    reloadCatalog,
    reloadContent,
    loadError,
    toggleMenu,
    loadBase,
    load,
    signOut,
    choose,
  };
}
