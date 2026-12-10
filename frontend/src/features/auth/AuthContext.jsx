import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setAccessToken, refreshAccessToken, publishSession, subscribeSession, withAuthLock, getAccessToken } from "../../services/api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authModal, setAuthModal] = useState({ open: false, tab: 'login', redirectTo: null });

  const openAuthModal = useCallback((options = {}) => {
    setAuthModal({
      open: true,
      tab: options.tab === 'register' ? 'register' : 'login',
      redirectTo: options.redirectTo || null,
    });
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModal((current) => (current.open ? { ...current, open: false, redirectTo: null } : current));
  }, []);

  useEffect(() => {
    let mounted = true;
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
  const login = async credentials => withAuthLock(async () => {
    const payload = await api.post('/auth/login', credentials);
    publishSession(payload.data, true);
    return payload.data.user;
  });
  const register = async form => withAuthLock(async () => {
    const payload = await api.post('/auth/register', form);
    publishSession(payload.data, true);
    return payload.data.user;
  });
  const logout = async ({ remote = true } = {}) => withAuthLock(async () => {
    if (remote) await api.post('/auth/logout');
    publishSession(null, true);
  });

  const updateProfile = async (form) => {
    const payload = await api.put('/auth/profile', form, { auth: true });
    setUser(payload.data);
    return payload.data;
  };

  const value = useMemo(() => ({
    user,
    loading,
    isAuthenticated: Boolean(user),
    isAdmin: user?.role === 'admin',
    authModal,
    openAuthModal,
    closeAuthModal,
    login,
    register,
    logout,
    updateProfile,
    setUser,
  }), [user, loading, authModal, openAuthModal, closeAuthModal]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth phải được dùng bên trong AuthProvider');
  return context;
};
