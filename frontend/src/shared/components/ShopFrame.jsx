import { scheduled } from '../utils/websiteSettings';
import { assetUrl } from '../../services/api/client';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight, HelpCircle, History, Layers, LayoutDashboard, LogIn, LogOut, Menu, RefreshCw, Store, UserRound, X,
} from 'lucide-react';
import { useNotify } from "../../features/checkout/StoreContext";
import { useAuth } from "../../features/auth/AuthContext";
import { useCatalog } from "../../features/catalog/CatalogContext";
import NotificationCenter from "../../features/notifications/components/NotificationCenter";

const groups = [
  { label: 'CỬA HÀNG', items: [['/', Store, 'Cửa hàng']] },
  { label: 'QUẢN LÝ TÀI KHOẢN', items: [['/account', UserRound, 'Tài khoản cá nhân'], ['/orders', History, 'Lịch sử đơn hàng']] },
  {
    label: 'DỊCH VỤ & HỖ TRỢ',
    items: [
      ['/services', Layers, 'Gói đang sử dụng'],
      ['/renew', RefreshCw, 'Gia hạn gói'],
      ['/faq', HelpCircle, 'Câu hỏi thường gặp'],
    ],
  },
];

export default function ShopFrame({ children }) {
  const notify = useNotify();
  const { user, logout, openAuthModal } = useAuth();
  const { settings } = useCatalog();
  const siteName = settings.site_name?.trim() || 'Hải Premium';
  const location = useLocation();
  const navigate = useNavigate();
  const [clock,setClock]=useState(Date.now);
  useEffect(()=>{const timer=setInterval(()=>setClock(Date.now()),60000);return()=>clearInterval(timer);},[]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem('hp_sidebar_collapsed') === '1'; } catch { return false; }
  });
  const navRef = useRef(null);
  const [pill, setPill] = useState({ top: 0, height: 0, ready: false });

  const toggleMenu = () => {
    if (window.innerWidth <= 760) {
      setSidebarOpen((open) => !open);
    } else {
      setSidebarCollapsed((prev) => {
        const next = !prev;
        try { localStorage.setItem('hp_sidebar_collapsed', next ? '1' : '0'); } catch { /* ignore */ }
        return next;
      });
    }
  };

  useEffect(() => {
    const measure = () => {
      const navEl = navRef.current;
      if (!navEl) return;
      const activeEl = navEl.querySelector('.shop-nav__link.is-active');
      if (!activeEl) {
        setPill((prev) => (prev.ready ? { ...prev, ready: false } : prev));
        return;
      }
      const navRect = navEl.getBoundingClientRect();
      const activeRect = activeEl.getBoundingClientRect();
      setPill({
        top: activeRect.top - navRect.top,
        height: activeRect.height,
        ready: true,
      });
    };
    const raf = window.requestAnimationFrame(measure);
    const timer = window.setTimeout(measure, 300);
    window.addEventListener('resize', measure);
    return () => {
      if (window.cancelAnimationFrame) window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener('resize', measure);
    };
  }, [location.pathname, location.search, location.hash, sidebarOpen, sidebarCollapsed]);

  useEffect(() => {
    if (!sidebarOpen) return undefined;
    const prevOverflow = window.document.body.style.overflow;
    window.document.body.style.overflow = 'hidden';
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setSidebarOpen(false);
    };
    const onResize = () => {
      if (window.innerWidth > 760) setSidebarOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      window.document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [sidebarOpen]);

  const signOut = async () => {
    setSidebarOpen(false);
    navigate('/', { replace: true });
    const { remoteError } = await logout();
    if (remoteError) {
      notify('Đã đăng xuất trên thiết bị này (máy chủ tạm thời không phản hồi).', 'info');
      return;
    }
    notify('Đã đăng xuất.', 'info');
  };
  return (
    <div className={`shop-dashboard ${sidebarCollapsed ? 'is-collapsed' : ''}`}>
      <aside className={`shop-sidebar ${sidebarOpen ? 'is-open' : ''}`}>
        <div className="shop-brand"><Link to="/" className="shop-brand__home" aria-label={`${siteName} - Trang chủ`} onClick={() => { setSidebarOpen(false); window.requestAnimationFrame(() => window.scrollTo({ top: 0 })); }}><img src={assetUrl(settings.site_logo)||"/assets/brand-icon.svg"} alt="" /><strong>{siteName}</strong></Link><button onClick={() => setSidebarOpen(false)} aria-label="Đóng menu"><X /></button></div>
        <nav className={`shop-nav ${pill.ready ? 'has-pill' : ''}`} ref={navRef}>
          {pill.ready && (
            <span
              className="shop-nav-pill"
              aria-hidden="true"
              style={{ transform: `translateY(${pill.top}px)`, height: `${pill.height}px` }}
            />
          )}
          {groups.map((group) => <div className="shop-nav-group" key={group.label}>
            <span className="shop-nav__label">{group.label}</span>
            {group.items.map(([to, Icon, label]) => {
              const [route, hash = ''] = to.split('#');
              const [path, query] = route.split('?');
              const shopActive = path === '/' && (location.pathname === '/' || location.pathname.startsWith('/products') || ['/cart', '/checkout'].includes(location.pathname))
                || (['/account', '/orders', '/services', '/renew'].includes(path) && location.pathname === path);
              const active = shopActive || (location.pathname === path
                && location.search === (query ? `?${query}` : '')
                && location.hash === (hash ? `#${hash}` : ''));
              return <Link key={label} to={to} title={label} onClick={() => setSidebarOpen(false)} aria-current={active ? 'page' : undefined} className={`shop-nav__link ${active ? 'is-active' : ''}`}><Icon /><span className="shop-nav__text">{label}</span></Link>;
            })}
          </div>)}
        </nav>
        <div className="shop-sidebar__bottom">
          <span className="shop-nav__label">HỆ THỐNG</span>
          {user?.role === 'admin' && (
            <Link
              to="/admin"
              title="Trang quản trị"
              className={`shop-nav__link ${location.pathname.startsWith('/admin') ? 'is-active' : ''}`}
              onClick={() => setSidebarOpen(false)}
            >
              <ArrowRight />
              <span className="shop-nav__text">Trang quản trị</span>
            </Link>
          )}
          {user ? (
            <button type="button" title="Đăng xuất" className="shop-nav__link" onClick={signOut}>
              <LogOut /><span className="shop-nav__text">Đăng xuất</span>
            </button>
          ) : (
            <button type="button" title="Đăng nhập" className="shop-nav__link" onClick={() => { setSidebarOpen(false); openAuthModal({ tab: 'login' }); }}>
              <LogIn /><span className="shop-nav__text">Đăng nhập</span>
            </button>
          )}
        </div>
      </aside>
      {sidebarOpen && <button className="shop-sidebar__scrim" onClick={() => setSidebarOpen(false)} aria-label="Đóng menu" />}

      <div className="shop-main">
        <header className="shop-topbar">
          <div className="shop-topbar__left">
            <button
              type="button"
              className="shop-menu-button pressable"
              onClick={toggleMenu}
              aria-label={sidebarOpen ? 'Đóng menu' : (sidebarCollapsed ? 'Mở rộng menu' : 'Thu gọn menu')}
              aria-expanded={sidebarOpen}
              title={sidebarCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
            >
              <Menu />
            </button>
            <Link
              to="/"
              className="shop-mobile-brand"
              aria-label={`${siteName} - Trang chủ`}
              onClick={() => {
                setSidebarOpen(false);
                window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
              }}
            >
              <span className="shop-mobile-brand__logo">
                <img src={assetUrl(settings.site_logo)||"/assets/brand-icon.svg"} alt="" />
              </span>
              <strong className="shop-mobile-brand__name">{siteName}</strong>
            </Link>
          </div>
          <div className="shop-topbar__right">
            {user && <NotificationCenter key={user.id} />}
            {user?.role === 'admin' && (
              <Link className="shop-admin-pill pressable" to="/admin" title="Trang quản trị">
                <LayoutDashboard size={15} />
                <span>Quản trị</span>
              </Link>
            )}
            {user ? (
              <Link
                className="shop-account-pill pressable"
                to="/account"
                aria-label="Tài khoản cá nhân"
                title={user.fullName || user.email}
              >
                <UserRound size={15} />
                <span>{user.fullName || 'Tài khoản'}</span>
              </Link>
            ) : (
              <>
                <button
                  type="button"
                  className="shop-auth-btn shop-auth-btn--ghost pressable"
                  onClick={() => openAuthModal({ tab: 'register' })}
                >
                  Đăng ký
                </button>
                <button
                  type="button"
                  className="shop-auth-btn shop-auth-btn--primary pressable"
                  onClick={() => openAuthModal({ tab: 'login' })}
                >
                  <LogIn size={15} /> Đăng nhập
                </button>
              </>
            )}
          </div>
        </header>

        {scheduled(settings,'banner',clock)&&settings.banner_text&&<div className="hp-site-banner" role="status">{settings.banner_text}</div>}
        {scheduled(settings,'notice',clock)&&settings.notice_message&&<div className={"hp-site-notice hp-site-notice--"+(settings.notice_type||"general")} role="status"><strong>{settings.notice_title||'Thông báo'}</strong><p>{settings.notice_message}</p></div>}
        <main key={location.pathname} className={location.pathname === '/' ? 'shop-content hp-route-enter' : 'shop-content shop-content--route hp-route-enter'}>
          {location.pathname === '/' ? children : <section className="shop-route-content">{children}</section>}
        </main>
      </div>
    </div>
  );
}
