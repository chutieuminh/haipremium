import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { useNotify } from '../../checkout/StoreContext';
import OrderHistory from '../components/OrderHistory';
import '../styles/order-history.css';

export default function OrderHistoryPage() {
  const { user } = useAuth();
  const notify = useNotify();
  const [searchParams] = useSearchParams();
  return (
    <div className="page page--muted account-page acc-page">
      <div className="container account-layout account-layout--no-sidebar">
        <main className="account-main acc-main acc-clean">
          <section className="acc-card-clean hp-depth-enter">
            <div className="acc-card-clean__head"><div><h1>Lịch sử đơn hàng</h1><p className="acc-card-clean__sub">Theo dõi đơn hàng trong tài khoản.</p></div></div>
            <OrderHistory key={user?.id} initialOrderCode={searchParams.get('order')} notify={notify} />
          </section>
        </main>
      </div>
    </div>
  );
}
