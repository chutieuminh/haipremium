import { useCallback, useEffect, useRef, useState } from 'react';
import { ordersApi } from '../../services/api/orders';

export function useCustomerOrders(userId) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const request = useRef(0);
  const pending = useRef(null);

  const loadOrders = useCallback(async ({ background = false } = {}) => {
    if (background && pending.current) return;
    const id = ++request.current;
    pending.current = id;
    if (!background) { setLoading(true); setLoadError(''); }
    try {
      const result = await ordersApi.history();
      if (request.current === id) { setOrders(result.data); setLoadError(''); }
    } catch (error) {
      if (request.current === id && !background) setLoadError(error.message);
    } finally {
      if (pending.current === id) pending.current = null;
      if (request.current === id) setLoading(false);
    }
  }, []);

  useEffect(() => {
    setOrders([]);
    if (!userId) { setLoading(false); return; }
    loadOrders();
    const refresh = () => { if (!document.hidden) void loadOrders({background:true}); };
    const timer = setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      request.current += 1;
      pending.current = null;
      clearInterval(timer);
      window.removeEventListener('focus',refresh);
      document.removeEventListener('visibilitychange',refresh);
    };
  }, [userId, loadOrders]);

  return { orders, loading, loadError, loadOrders };
}
