import { assetUrl } from '../../services/api/client';
import { useEffect, useLayoutEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowUpRight,
  LockKeyhole,
  RefreshCw,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../../features/auth/AuthContext';
import { useCatalog } from '../../features/catalog/CatalogContext';
import { getSupportLinks } from '../constants/contact';

export default function MaintenanceGate({ children }) {
  const { settings, reloadContent } = useCatalog();
  const { user, openAuthModal } = useAuth();
  const location = useLocation();
  const [checking, setChecking] = useState(false);
  const [scheduleTick, setScheduleTick] = useState(0);

  const isMaintenance = settings?.maintenance_mode === 'true';
  useEffect(() => {
    const boundaries = [settings?.maintenance_starts_at, settings?.maintenance_ends_at]
      .filter(Boolean)
      .map((value) => Date.parse(`${value}:00+07:00`))
      .filter((value) => Number.isFinite(value) && value > Date.now())
      .sort((a, b) => a - b);
    if (!boundaries.length) return undefined;
    const timer = window.setTimeout(() => {
      setScheduleTick((value) => value + 1);
      void reloadContent();
    }, Math.min(boundaries[0] - Date.now() + 1000, 2147483000));
    return () => window.clearTimeout(timer);
  }, [settings?.maintenance_starts_at, settings?.maintenance_ends_at, scheduleTick, reloadContent]);
  useEffect(() => {
    if (location.pathname.startsWith('/admin') || location.pathname === '/login') return undefined;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void reloadContent({ reusePending: true });
    }, 60000);
    return () => window.clearInterval(timer);
  }, [location.pathname, reloadContent]);
  const isAdminRoute = location.pathname.startsWith('/admin') || location.pathname === '/login';
  const isAdminUser = user?.role === 'admin';
  const showMaintenanceScreen = isMaintenance && !isAdminRoute && !isAdminUser;

  useLayoutEffect(() => {
    if (!showMaintenanceScreen) return undefined;
    const root = window.document.documentElement;
    root.classList.add('hp-user-theme');
    root.classList.remove('hp-admin-theme');
    return undefined;
  }, [showMaintenanceScreen]);

  if (!isMaintenance) return children;
  if (isAdminRoute) return children;

  if (isAdminUser) {
    return (
      <>
        <div className="hp-maint-banner" role="status">
          <span>
            <Wrench size={15} /> Chế độ bảo trì đang bật — chỉ quản trị viên nhìn thấy cửa hàng.
          </span>
          {user?.isSuperAdmin === true && <Link to="/admin?tab=super-emergency">Tắt bảo trì</Link>}
        </div>
        {children}
      </>
    );
  }

  const siteName = settings?.site_name?.trim() || 'Hải Premium';
  const message = settings?.maintenance_message?.trim()
    || 'Hệ thống đang bảo trì nâng cấp dịch vụ. Vui lòng quay lại sau ít phút hoặc liên hệ Zalo hỗ trợ.';
  const { zalo: zaloUrl, telegram: telegramUrl } = getSupportLinks(settings);

  const handleRecheck = async () => {
    if (checking) return;
    setChecking(true);
    try {
      await reloadContent();
    } finally {
      window.setTimeout(() => setChecking(false), 380);
    }
  };

  return (
    <div className="hp-maint-screen">
      <div className="hp-maint-screen__bg" aria-hidden="true" />

      <div className="hp-maint-shell">
        <main className="hp-maint-card" role="main">
          <div className="hp-maint-hero" aria-hidden="true">
            <Wrench size={50} strokeWidth={1.85} />
          </div>

          <div className="hp-maint-brand">
            <img src={assetUrl(settings.site_logo)||"/assets/brand-icon.svg"} alt="" />
            <strong>{siteName}</strong>
          </div>

          <h1>Hệ thống đang bảo trì</h1>

          <p className="hp-maint-desc">{message}</p>

          {(zaloUrl || telegramUrl) && (
            <div className="hp-maint-actions">
              {zaloUrl&&<a
                href={zaloUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hp-maint-btn hp-maint-btn--zalo"
              >
                <span className="hp-maint-btn__brand-icon">
                  <img src="/assets/zalo_icon.svg" alt="" />
                </span>
                <span>Hỗ trợ qua Zalo</span>
                <ArrowUpRight size={15} className="hp-maint-btn__arrow" />
              </a>}

              {telegramUrl&&<a
                href={telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hp-maint-btn hp-maint-btn--telegram"
              >
                <span className="hp-maint-btn__brand-icon">
                  <img src="/assets/telegram_icon.svg" alt="" />
                </span>
                <span>Liên hệ Telegram</span>
                <ArrowUpRight size={15} className="hp-maint-btn__arrow" />
              </a>}
            </div>
          )}

          <div className="hp-maint-retry">
            <button
              type="button"
              className="hp-maint-retry__btn"
              onClick={handleRecheck}
              disabled={checking}
            >
              <RefreshCw size={14} className={checking ? 'hp-maint-spin' : ''} />
              <span>{checking ? 'Đang kiểm tra trạng thái...' : 'Kiểm tra lại trạng thái hệ thống'}</span>
            </button>
          </div>
        </main>

        <footer className="hp-maint-footer">
          <span className="hp-maint-footer__note">Dành cho đội ngũ vận hành</span>
          <button
            type="button"
            className="hp-maint-footer__admin"
            onClick={() => openAuthModal({ tab: 'login', redirectAdminToDashboard: true })}
          >
            <LockKeyhole size={13} />
            <span>Đăng nhập quản trị</span>
          </button>
        </footer>
      </div>
    </div>
  );
}
