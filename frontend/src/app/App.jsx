import { useEffect } from 'react';
import AuthModal from '../features/auth/components/AuthModal';
import ContactWidget from '../shared/components/ContactWidget';
import MaintenanceGate from '../shared/components/MaintenanceGate';
import Toast from '../shared/components/Toast';
import AppRoutes from './AppRoutes';
import { ScrollToTop, ScrollToTopButton } from './RouteScroll';

export default function App() {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType || '')) return;
      const preload = () => { void import('../features/catalog/pages/ProductsPage').catch(() => {}); void import('../features/checkout/pages/CheckoutPage').catch(() => {}); };
      if (window.requestIdleCallback) window.requestIdleCallback(preload, { timeout: 3000 }); else preload();
    }, 2500);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <>
      <ScrollToTop />
      <MaintenanceGate>
        <AppRoutes />
      </MaintenanceGate>
      <AuthModal />
      <ContactWidget />
      <ScrollToTopButton />
      <Toast />
    </>
  );
}
