import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { useStore } from '../../checkout/StoreContext';
import { ordersApi } from '../../../services/api/orders';
import OrderHistory from '../components/OrderHistory';

export default function OrderHistoryPage() {
  const { user } = useAuth();
  const { notify } = useStore();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(0);

  const loadOrders = async ({ refresh = false } = {}) => {
    const id = ++request.current;
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const result = await ordersApi.history();
      if (id === request.current) setOrders(result.data);
    } catch (err) {
      if (id === request.current) setError(err.message);
    } finally {
      if (id === request.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  };

  useEffect(() => {
    setOrders([]);
    if (user?.id) loadOrders();
    return () => { request.current += 1; };
  }, [user?.id]);

  const requestSupport = order => navigate('/account?tab=support', {
    state: { supportOrder: { id: order.id, orderCode: order.orderCode } },
  });

  return (
    <div className="page page--muted account-page acc-page">
      <div className="container account-layout account-layout--no-sidebar">
        <main className="account-main acc-main acc-clean">
          {error && <div role="alert" className="api-warning">{error} <button type="button" onClick={() => loadOrders({ refresh: true })}>Thử lại</button></div>}
          {loading ? <div className="loading-panel">Đang tải đơn hàng...</div> : (!error || orders.length > 0) && (
            <section className="acc-card-clean hp-depth-enter">
              <div className="acc-card-clean__head">
                <div>
                  <h1>Lịch sử đơn hàng</h1>
                  <p className="acc-card-clean__sub">{orders.length} đơn hàng trong tài khoản.</p>
                </div>
              </div>
              <OrderHistory orders={orders} initialOrderCode={searchParams.get('order')}
                onSupport={requestSupport} notify={notify}
                onRefresh={() => loadOrders({ refresh: true })} refreshing={refreshing} />
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
