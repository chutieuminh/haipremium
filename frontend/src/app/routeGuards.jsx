import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext';
import BrandPreloader from '../shared/components/BrandPreloader';

export function AuthPromptRedirect({ redirectTo = null, tab = 'login', fromLogin = false }) {
  const { user, loading, openAuthModal } = useAuth();
  const shouldOpen = !loading && !user;

  useEffect(() => {
    if (shouldOpen) {
      openAuthModal({ tab, redirectTo, redirectAdminToDashboard: fromLogin });
    }
  }, [shouldOpen, openAuthModal, tab, redirectTo, fromLogin]);

  if (loading) return <BrandPreloader compact label="Đang kiểm tra phiên..." />;
  if (user) {
    const destination = redirectTo || (fromLogin && user.role === 'admin' ? '/admin' : '/');
    return <Navigate to={destination} replace />;
  }
  return <Navigate to="/" replace />;
}

export function ProtectedRoute({ children, admin = false }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <BrandPreloader compact label="Đang kiểm tra phiên..." />;
  if (!user) return <AuthPromptRedirect redirectTo={`${location.pathname}${location.search}`} />;
  if (admin && user.role !== 'admin') return <Navigate to="/account" replace />;
  return children;
}
