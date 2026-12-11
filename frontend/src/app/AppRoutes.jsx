import PolicyPage from '../shared/pages/PolicyPage';
import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Layout from '../shared/components/Layout';
import BrandPreloader from '../shared/components/BrandPreloader';
import HomePage from '../features/catalog/pages/HomePage';
import { AuthPromptRedirect, ProtectedRoute } from './routeGuards';

const ProductsPage = lazy(() => import("../features/catalog/pages/ProductsPage"));
const ProductDetailPage = lazy(() => import("../features/catalog/pages/ProductDetailPage"));
const CheckoutPage = lazy(() => import("../features/checkout/pages/CheckoutPage"));
const OrderHistoryPage = lazy(() => import("../features/orders/pages/OrderHistoryPage"));
const AccountPage = lazy(() => import("../features/account/pages/AccountPage"));
const ServicePage = lazy(() => import("../features/services/pages/ServicePage"));
const AdminPage = lazy(() => import("../features/admin/pages/AdminPage"));
const GuidePage = lazy(() => import("../features/guide/pages/GuidePage"));
const FaqPage = lazy(() => import("../features/guide/pages/FaqPage"));
const NotFoundPage = lazy(() => import("../shared/pages/NotFoundPage"));

function AccountRoute() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const tab = params.get('tab');
  if (['orders', 'services', 'renew'].includes(tab)) {
    params.delete('tab');
    return <Navigate to={{ pathname: `/${tab}`, search: params.toString() }} state={location.state} replace />;
  }
  return <AccountPage />;
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<BrandPreloader compact label="Đang tải trang..." />}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/products" element={<ProductsPage />} />
          <Route path="/products/:slug" element={<ProductDetailPage />} />
          <Route path="/cart" element={<Navigate to="/checkout" replace />} />
          <Route path="/checkout" element={<ProtectedRoute><CheckoutPage /></ProtectedRoute>} />
          <Route path="/account" element={<ProtectedRoute><AccountRoute /></ProtectedRoute>} />
          <Route path="/services" element={<ProtectedRoute><ServicePage /></ProtectedRoute>} />
          <Route path="/renew" element={<ProtectedRoute><ServicePage renew /></ProtectedRoute>} />
          <Route path="/orders" element={<ProtectedRoute><OrderHistoryPage /></ProtectedRoute>} />
          <Route path="/guide" element={<GuidePage />} />
          <Route path="/policy/:key" element={<PolicyPage />} />
          <Route path="/faq" element={<FaqPage />} />
          <Route path="/support" element={<Navigate to="/faq#contact" replace />} />
          <Route path="/login" element={<AuthPromptRedirect fromLogin />} />
          <Route path="/admin" element={<ProtectedRoute admin><AdminPage /></ProtectedRoute>} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
