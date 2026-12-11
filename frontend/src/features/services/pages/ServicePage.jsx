import { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { useCatalog } from '../../catalog/CatalogContext';
import { useStore } from '../../checkout/StoreContext';
import { useCustomerOrders } from '../../orders/useCustomerOrders';
import { ZALO_CONTACT_URL, safeContact } from '../../../shared/constants/contact';
import { buildUserServices } from '../serviceRecords';
import { useServiceClock } from '../useServiceClock';
import RenewalPanel from '../components/RenewalPanel';
import ActiveServicesPanel from '../components/ActiveServicesPanel';

export default function ServicePage({ renew = false }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { products, settings } = useCatalog();
  const { addToCart, syncing, notify } = useStore();
  const { orders, loading, loadError, loadOrders } = useCustomerOrders(user.id);
  const now = useServiceClock();
  const services = useMemo(() => buildUserServices(orders, products, now), [orders, products, now]);
  const onSupportOrder = (order) => navigate('/faq#contact', { state: { supportOrder: { orderCode: order.orderCode } } });

  let content;
  if (loading) {
    content = <div className="loading-panel">Đang tải danh sách dịch vụ...</div>;
  } else if (loadError) {
    content = (
      <div className="api-warning" role="alert">
        {loadError}{' '}
        <button type="button" onClick={loadOrders}>Thử lại</button>
      </div>
    );
  } else if (renew) {
    content = (
      <RenewalPanel
        services={services}
        orders={orders}
        catalogProducts={products}
        addToCart={addToCart}
        syncing={syncing}
        zaloUrl={safeContact(settings?.zalo_url, ZALO_CONTACT_URL)}
        focusedKey={searchParams.get('service')}
        onSupportOrder={onSupportOrder}
        notify={notify}
      />
    );
  } else {
    content = (
      <ActiveServicesPanel
        services={services}
        onRenewService={(service) => navigate(`/renew?service=${encodeURIComponent(service.key)}`)}
        notify={notify}
      />
    );
  }

  return (
    <div className="page page--muted account-page acc-page">
      <div className="container account-layout account-layout--no-sidebar">
        <div className="account-main acc-main acc-clean">{content}</div>
      </div>
    </div>
  );
}
