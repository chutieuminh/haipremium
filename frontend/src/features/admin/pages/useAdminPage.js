import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";


import { api, getAllPages } from "../../../services/api/client";
import { useAuth } from "../../auth/AuthContext";
import { useStore } from "../../checkout/StoreContext";
import { useCatalog } from "../../catalog/CatalogContext";

const endpointMap = {
  "Đơn hàng": "/admin/orders",
  "Sản phẩm": "/admin/products",
  "Gói sản phẩm": "/admin/packages",
  "Khách hàng": "/admin/users",
  "Mã giảm giá": "/admin/coupons",
  "Yêu cầu hỗ trợ": "/admin/support-requests",
  "Cài đặt": "/admin/settings",
};

const paginatedTabs = new Set([
  "Đơn hàng",
  "Sản phẩm",
  "Khách hàng",
  "Gói sản phẩm",
  "Mã giảm giá",
  "Yêu cầu hỗ trợ",
]);

export function useAdminPage() {
  const [active, setActive] = useState("Tổng quan");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem("hp_admin_collapsed") === "1";
    } catch {
      return false;
    }
  });
  const [dashboard, setDashboard] = useState(null);
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [products, setProducts] = useState([]);
  const [packages, setPackages] = useState([]);
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(1);
  const [total, setTotal] = useState(0);
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [pill, setPill] = useState({ top: 0, height: 0, ready: false });

  const navRef = useRef(null);
  const baseRequest = useRef(0);
  const requestId = useRef(0);
  const activeRef = useRef(active);
  activeRef.current = active;

  const { user, logout } = useAuth();
  const { notify } = useStore();
  const { reload: reloadCatalog, reloadContent } = useCatalog();
  const [loadError, setLoadError] = useState("");
  const navigate = useNavigate();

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
      if (active === "Gói sản phẩm")
        jobs.push(
          getAllPages("/admin/products?limit=100", { auth: true }).then((p) => {
            if (id === baseRequest.current) setProducts(p.data);
          }),
        );
      if (active === "Đơn hàng")
        jobs.push(
          getAllPages("/admin/packages?limit=100", { auth: true }).then((p) => {
            if (id === baseRequest.current)
              setPackages(p.data.filter((item) => item.isActive));
          }),
        );
      await Promise.all(jobs);
    } catch (error) {
      if (id === baseRequest.current) notify(error.message, "error");
    }
  };

  const load = async () => {
    if (active !== activeRef.current) return;
    const id = ++requestId.current;
    const current = active;
    setLoading(true);
    setLoadError("");
    try {
      if (active === "Tổng quan") {
        const payload = await api.get("/admin/dashboard", { auth: true });
        if (id === requestId.current && current === activeRef.current)
          setDashboard(payload.data);
      } else {
        const paging = paginatedTabs.has(active);
        const suffix = paging
          ? "?limit=30&page=" +
            page +
            (debouncedQuery ? "&q=" + encodeURIComponent(debouncedQuery) : "")
          : "";
        const payload = await api.get(endpointMap[active] + suffix, {
          auth: true,
        });
        if (id !== requestId.current || current !== activeRef.current) return;
        setData(payload.data);
        setTotal(payload.pagination?.totalItems ?? payload.data.length ?? 0);
        const pages = payload.pagination?.totalPages || 1;
        setPageCount(pages);
        if (page > pages) setPage(pages);
      }
    } catch (error) {
      if (id === requestId.current && current === activeRef.current)
        setLoadError(error.message);
    } finally {
      if (id === requestId.current && current === activeRef.current)
        setLoading(false);
    }
  };

  useEffect(() => {
    loadBase();
  }, [active]);
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);
  useEffect(() => {
    load();
  }, [active, page, debouncedQuery]);

  const filtered = useMemo(() => {
    if (paginatedTabs.has(active) || !Array.isArray(data) || !query.trim())
      return data;
    const text = query.toLowerCase();
    return data.filter((item) =>
      [
        item.name,
        item.title,
        item.fullName,
        item.email,
        item.phone,
        item.orderCode,
        item.customerName,
        item.customerEmail,
        item.customerPhone,
        item.code,
        item.subject,
        item.description,
        item.product?.name,
        item.status,
        item.orderStatus,
        item.id,
      ].some((value) =>
        String(value ?? "")
          .toLowerCase()
          .includes(text),
      ),
    );
  }, [data, query, active]);

  const signOut = async () => {
    try {
      await logout();
      navigate("/");
    } catch (e) {
      notify(e.message, "error");
    }
  };

  const choose = (label) => {
    if (label === active) return;
    ++requestId.current;
    setLoading(true);
    setData([]);
    setActive(label);
    setSidebarOpen(false);
    setPage(1);
    setDebouncedQuery("");
    setQuery("");
  };

  
  return { active, sidebarOpen, setSidebarOpen, sidebarCollapsed, dashboard, loading, query, setQuery, products, packages, page, setPage, pageCount, total, pill, navRef, user, notify, reloadCatalog, reloadContent, loadError, toggleMenu, loadBase, load, filtered, signOut, choose };
}
