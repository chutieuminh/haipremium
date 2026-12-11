import { useParams, Link } from 'react-router-dom';
import { useCatalog } from '../../features/catalog/CatalogContext';
const titles={terms:'Điều khoản sử dụng',return_policy:'Chính sách đổi trả',refund_policy:'Chính sách hoàn tiền',payment_policy:'Chính sách thanh toán'};
export default function PolicyPage(){const {key}=useParams();const {settings}=useCatalog();return <section className="hp-policy-page"><Link to="/">Về cửa hàng</Link><h1>{titles[key]||'Chính sách'}</h1>{settings.policy_version&&<p>Phiên bản: {settings.policy_version}</p>}{settings.policy_updated&&<p>Ngày cập nhật: {settings.policy_updated}</p>}<div className="hp-config-text">{titles[key]&&settings[key]?settings[key]:'Chưa có nội dung.'}</div></section>;}
