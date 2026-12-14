import { useCallback, useEffect, useRef, useState } from 'react';
import { ordersApi, ORDER_HISTORY_REFRESH_MS, readOrderHistory } from '../../services/api/orders';

export function useCustomerOrders(userId, enabled = true) {
  const [loadedFor, setLoadedFor] = useState(userId);
  const [orders, setOrders] = useState(() => userId ? readOrderHistory(userId)?.data || [] : []);
  const [loading, setLoading] = useState(() => !userId || !readOrderHistory(userId));
  const [loadError, setLoadError] = useState('');
  const request = useRef(0);
  const pending = useRef(null);

  const loadOrders = useCallback(async ({ background = false, force = !background } = {}) => {
    if (!userId) return;
    if (background && pending.current) return;
    const id = ++request.current;
    pending.current = id;
    if (!background) { setLoading(true); setLoadError(''); }
    try {
      const result = await ordersApi.history(userId, { force });
      if (request.current === id) { setOrders(result.data); setLoadError(''); }
    } catch (error) {
      if (request.current === id && !background) setLoadError(error.message);
    } finally {
      if (pending.current === id) pending.current = null;
      if (request.current === id) setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!userId || !enabled) return undefined;
    const cached = readOrderHistory(userId);
    setLoadedFor(userId);
    setOrders(cached?.data || []);
    setLoadError('');
    setLoading(!cached);
    void loadOrders({ background: Boolean(cached), force: false });
    const refresh = () => { if (!document.hidden) void loadOrders({background:true}); };
    const timer = setInterval(refresh, ORDER_HISTORY_REFRESH_MS);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      request.current += 1;
      pending.current = null;
      clearInterval(timer);
      window.removeEventListener('focus',refresh);
      document.removeEventListener('visibilitychange',refresh);
    };
  }, [userId, enabled, loadOrders]);

  if (!userId || loadedFor !== userId) {
    return { orders: [], loading: Boolean(userId), loadError: '', loadOrders };
  }
  return { orders, loading, loadError, loadOrders };
}
