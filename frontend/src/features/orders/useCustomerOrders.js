import { useCallback, useEffect, useRef, useState } from 'react';
import { ordersApi } from '../../services/api/orders';

export function useCustomerOrders(userId) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const request = useRef(0);

  const loadOrders = useCallback(async () => {
    const id = ++request.current;
    setLoading(true);
    setLoadError('');
    try {
      const result = await ordersApi.history();
      if (request.current === id) setOrders(result.data);
    } catch (error) {
      if (request.current === id) setLoadError(error.message);
    } finally {
      if (request.current === id) setLoading(false);
    }
  }, []);

  useEffect(() => {
    setOrders([]);
    if (userId) loadOrders();
    return () => {
      request.current += 1;
    };
  }, [userId, loadOrders]);

  return { orders, loading, loadError, loadOrders };
}
