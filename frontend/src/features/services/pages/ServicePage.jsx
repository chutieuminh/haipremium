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
  const services = useMemo(() => buildUserServices(orders, products, now, Number(settings.expiry_warning_days)||7), [orders, products, now,settings.expiry_warning_days]);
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
        services={services.filter(s=>settings[s.state==='expired'?'renew_after':'renew_before']!=='false')}
        orders={orders}
        catalogProducts={products}
        addToCart={addToCart}
        syncing={syncing}
        zaloUrl={settings.zalo_enabled==='false'?null:safeContact(settings?.zalo_url, ZALO_CONTACT_URL)}
        focusedKey={searchParams.get('service')||services.find(s=>String(s.itemId)===searchParams.get('item'))?.key}
        onSupportOrder={onSupportOrder}
        notify={notify}
      />
    );
  } else {
    content = (
      <ActiveServicesPanel
        services={services}
        onRenewService={(service) => {if(settings[service.state==='expired'?'renew_after':'renew_before']==='false'){notify('Cửa hàng chưa cho phép gia hạn ở trạng thái này.','error');return;}navigate(`/renew?service=${encodeURIComponent(service.key)}`);}}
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
