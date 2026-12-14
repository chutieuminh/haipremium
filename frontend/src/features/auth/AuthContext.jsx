import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  api,
  setAccessToken,
  refreshAccessToken,
  publishSession,
  subscribeSession,
  updateSessionUser,
  withAuthLock,
  getAccessToken,
} from "../../services/api/client";
import { hasPendingLogout, setPendingLogout } from '../../services/api/session';

const AuthContext = createContext(null);

const CLOSED_MODAL = { open: false, tab: 'login', forgot: false, redirectTo: null, redirectAdminToDashboard: false };

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authModal, setAuthModal] = useState(CLOSED_MODAL);
  const [passwordCompletion, setPasswordCompletion] = useState(null);

  const openAuthModal = useCallback((options = {}) => {
    setAuthModal({
      open: true,
      tab: options.tab === 'register' ? 'register' : 'login',
      forgot: options.tab !== 'register' && Boolean(options.forgot),
      redirectTo: options.redirectTo || null,
      redirectAdminToDashboard: Boolean(options.redirectAdminToDashboard),
    });
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModal((current) => (current.open ? CLOSED_MODAL : current));
  }, []);

  useEffect(() => {
    let mounted = true;
    if (hasPendingLogout()) {
      void withAuthLock(async () => {
        if (!hasPendingLogout()) return;
        try {
          await api.post('/auth/logout');
          setPendingLogout(false);
        } catch {
          // Keep the local sign-out until the server can be reached.
        }
      }).catch(() => {}).finally(() => { if (mounted) setLoading(false); });
      return () => { mounted = false; };
    }
    refreshAccessToken()
      .then((payload) => {
        if (!mounted) return;
        if (getAccessToken() === payload.accessToken) setUser(payload.user);
      })
      .catch(() => {
        if (mounted && !getAccessToken()) { setAccessToken(null); setUser(null); }
      })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  useEffect(() => subscribeSession(payload => { setUser(payload?.user || null); setLoading(false); }), []);

  const login = useCallback(async (credentials) => withAuthLock(async () => {
    const payload = await api.post('/auth/login', credentials);
    setPendingLogout(false);
    publishSession(payload.data, true);
    return payload.data.user;
  }), []);

  const loginGoogle = useCallback(async (form) => withAuthLock(async () => {
    const payload = await api.post('/auth/google', form);
    if (payload.data.accessToken) {
      setPendingLogout(false);
      publishSession(payload.data, true);
    }
    return payload.data;
  }), []);

  const register = useCallback((form) => api.post('/auth/register', form), []);

  const requestPasswordReset = useCallback(async (email) => {
    const payload = await api.post('/auth/password-reset/request', { email });
    return payload;
  }, []);

  const resetPassword = useCallback(async (form) => {
    const payload = await api.post('/auth/password-reset/confirm', form);
    return payload;
  }, []);

  const verifyEmailCode = useCallback(async (form) => {
    const payload = await api.post('/auth/email-code/verify', form);
    return payload.data.token;
  }, []);

  const logout = useCallback(async ({ remote = true } = {}) => withAuthLock(async () => {
    let remoteError = null;
    if (remote) {
      setPendingLogout(true);
      try {
        await api.post('/auth/logout', undefined, { auth: true, retry: false });
        setPendingLogout(false);
      } catch (error) {
        remoteError = error;
      }
    }
    publishSession(null, true);
    return { remoteError };
  }), []);

  const updateProfile = useCallback(async (form) => {
    const payload = await api.put('/auth/profile', form, { auth: true });
    updateSessionUser(payload.data);
    return payload.data;
  }, []);

  const value = useMemo(() => ({
    user,
    loading,
    isAuthenticated: Boolean(user),
    isAdmin: user?.role === 'admin',
    authModal,
    openAuthModal,
    closeAuthModal,
    login,
    loginGoogle,
    register,
    requestPasswordReset,
    resetPassword,
    verifyEmailCode,
    passwordCompletion,
    setPasswordCompletion,
    logout,
    updateProfile,
    setUser,
  }), [user, loading, authModal, openAuthModal, closeAuthModal, login, loginGoogle, register, requestPasswordReset, resetPassword, verifyEmailCode, passwordCompletion, logout, updateProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth phải được dùng bên trong AuthProvider');
  return context;
};
