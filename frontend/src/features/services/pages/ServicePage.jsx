import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { useCatalog } from '../../catalog/CatalogContext';
import { useStore } from '../../checkout/StoreContext';
import { useCustomerOrders } from '../../orders/useCustomerOrders';
import { ZALO_CONTACT_URL, safeContact } from '../../../shared/constants/contact';
import { buildUserServices } from '../serviceRecords';
import { useServiceClock } from '../useServiceClock';
import ActiveServicesPanel from '../components/ActiveServicesPanel';

export default function ServicePage() {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { products, settings } = useCatalog();
  const { addToCart, syncing, notify } = useStore();
  const { orders, loading, loadError, loadOrders } = useCustomerOrders(user?.id);
  const now = useServiceClock();
  const services = useMemo(
    () => buildUserServices(orders, products, now, Number(settings.expiry_warning_days) || 7),
    [orders, products, now, settings.expiry_warning_days],
  );

  const focusedKey =
    searchParams.get('service') ||
    services.find((s) => String(s.itemId) === searchParams.get('item'))?.key;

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
  } else {
    content = (
      <ActiveServicesPanel
        services={services}
        orders={orders}
        catalogProducts={products}
        settings={settings}
        addToCart={addToCart}
        syncing={syncing}
        zaloUrl={settings.zalo_enabled === 'false' ? null : safeContact(settings?.zalo_url, ZALO_CONTACT_URL)}
        focusedKey={focusedKey}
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
