import { Suspense, useLayoutEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import ShopFrame from './ShopFrame';

export default function Layout() {
  const { pathname } = useLocation();
  const isAdmin = pathname.startsWith('/admin');

  useLayoutEffect(() => {
    const root = window.document.documentElement;
    root.classList.toggle('hp-user-theme', !isAdmin);
    root.classList.toggle('hp-admin-theme', isAdmin);
    return () => {
      root.classList.remove('hp-user-theme', 'hp-admin-theme');
    };
  }, [isAdmin]);

  if (isAdmin) return <Outlet />;
  return <ShopFrame><Suspense fallback={<div className="loading-panel" role="status">Đang tải trang...</div>}><Outlet /></Suspense></ShopFrame>;
}
