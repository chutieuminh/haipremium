import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { api, getAllPages } from "../../../services/api/client";
import { useAuth } from "../../auth/AuthContext";
import { useNotify } from "../../checkout/StoreContext";
import { useCatalog } from "../../catalog/CatalogContext";

const endpointMap = {
  "Dịch vụ & gia hạn": "/admin/services",
  "Báo cáo": "/admin/finance",
  "Đơn hàng": "/admin/orders",
  "Sản phẩm": "/admin/products",
  "Gói sản phẩm": "/admin/packages",
  "Khách hàng": "/admin/users",
  "Mã giảm giá": "/admin/coupons",
  "Hỗ trợ & bảo hành": "/admin/support-requests",
  "Cài đặt": "/admin/settings",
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
  support: "Hỗ trợ & bảo hành",
  settings: "Cài đặt",
};

const labelToTabSlug = Object.fromEntries(
  Object.entries(tabSlugToLabel).map(([slug, label]) => [label, slug]),
);

const paginatedTabs = new Set([
  "Dịch vụ & gia hạn",
  "Đơn hàng",
  "Sản phẩm",
  "Khách hàng",
  "Gói sản phẩm",
  "Mã giảm giá",
  "Hỗ trợ & bảo hành",
]);

const serverPagedTabs = paginatedTabs;
const defaultSort = (active) => ({
  "Dịch vụ & gia hạn": "expiry",
  "Hỗ trợ & bảo hành": "pending_first",
  "Sản phẩm": "sold",
  "Gói sản phẩm": "product",
}[active] || "newest");
const initialFilter = (active) => ({ status: "all", sort: defaultSort(active), page: 1, q: "", productId: "all" });

export function useAdminPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialActive = tabSlugToLabel[searchParams.get("tab")] || "Tổng quan";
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

  const { user, logout } = useAuth();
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
    const fromUrl = tabSlugToLabel[searchParams.get("tab")] || "Tổng quan";
    if (fromUrl !== activeRef.current) {
      ++requestId.current;
      setLoading(true);
      setData([]);
      setServerMeta(null);
      setServerFilter(initialFilter(fromUrl));
      loadedActive.current = null;
      setActive(fromUrl);
    }
  }, [searchParams]);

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
    else if (active !== "Báo cáo") setLoading(true);
    setLoadError("");
    try {
      if (active === "Tổng quan") {
        const payload = await api.get("/admin/dashboard", { auth: true });
        if (id === requestId.current && current === activeRef.current) {
          setDashboard(payload.data);
        }
      } else if (active === "Báo cáo") {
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
      notify("Đã đăng xuất trên thiết bị này.", "info");
    }
  };

  const choose = (label) => {
    setSidebarOpen(false);
    if (label === active) return;
    ++requestId.current;
    setLoading(label !== "Báo cáo");
    setData([]);
    setServerMeta(null);
    setServerFilter(initialFilter(label));
    loadedActive.current = null;
    setActive(label);
    const slug = labelToTabSlug[label];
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
