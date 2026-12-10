import { Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { lazy, Suspense, useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import Layout from "../shared/components/Layout";
const HomePage = lazy(() => import("../features/catalog/pages/HomePage"));
const ProductsPage = lazy(() => import("../features/catalog/pages/ProductsPage"));
const ProductDetailPage = lazy(() => import("../features/catalog/pages/ProductDetailPage"));
const CheckoutPage = lazy(() => import("../features/checkout/pages/CheckoutPage"));
const OrderHistoryPage = lazy(() => import("../features/orders/pages/OrderHistoryPage"));
const AccountPage = lazy(() => import("../features/account/pages/AccountPage"));
const AdminPage = lazy(() => import("../features/admin/pages/AdminPage"));
const GuidePage = lazy(() => import("../features/guide/pages/GuidePage"));
const SupportPage = lazy(() => import("../features/support/pages/SupportPage"));
const NotFoundPage = lazy(() => import("../shared/pages/NotFoundPage"));
import { useAuth } from "../features/auth/AuthContext";
import AuthModal from "../features/auth/components/AuthModal";
import ContactWidget from "../shared/components/ContactWidget";
import Toast from "../shared/components/Toast";
import BrandPreloader, { InitialPreloader } from "../shared/components/BrandPreloader";

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      window.requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [pathname, hash]);
  return null;
}

function ScrollToTopButton() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 420);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <button
      className={`scroll-top-button ${visible ? 'is-visible' : ''}`}
      type="button"
      aria-label="Cuộn lên đầu trang"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
    >
      <ArrowUp size={20} />
    </button>
  );
}

function AuthPromptRedirect({ redirectTo = null, tab = 'login' }) {
  const { openAuthModal } = useAuth();
  useEffect(() => {
    openAuthModal({ tab, redirectTo });
  }, [openAuthModal, tab, redirectTo]);
  return <Navigate to="/" replace />;
}

function ProtectedRoute({ children, admin = false }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <BrandPreloader compact label="Đang kiểm tra phiên..." />;
  if (!user) return <AuthPromptRedirect redirectTo={`${location.pathname}${location.search}`} />;
  if (admin && user.role !== 'admin') return <Navigate to="/account" replace />;
  return children;
}

function AccountRoute() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  if (params.get('tab') === 'orders') {
    params.delete('tab');
    return <Navigate to={{ pathname: '/orders', search: params.toString() }} replace />;
  }
  return <AccountPage />;
}

export default function App() {
  return (
    <>
      <InitialPreloader />
      <ScrollToTop />
      <Suspense fallback={<BrandPreloader compact label="Đang tải trang..." />}><Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/products" element={<ProductsPage />} />
          <Route path="/products/:slug" element={<ProductDetailPage />} />
          <Route path="/cart" element={<Navigate to="/checkout" replace />} />
          <Route path="/checkout" element={<ProtectedRoute><CheckoutPage /></ProtectedRoute>} />
          <Route path="/account" element={<ProtectedRoute><AccountRoute /></ProtectedRoute>} />
          <Route path="/orders" element={<ProtectedRoute><OrderHistoryPage /></ProtectedRoute>} />
          <Route path="/guide" element={<GuidePage />} />
          <Route path="/support" element={<SupportPage />} />
          <Route path="/login" element={<AuthPromptRedirect />} />
          <Route path="/admin" element={<ProtectedRoute admin><AdminPage /></ProtectedRoute>} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes></Suspense>
      <AuthModal />
      <ContactWidget />
      <ScrollToTopButton />
      <Toast />
    </>
  );
}
