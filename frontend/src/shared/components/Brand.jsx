import { assetUrl } from '../../services/api/client';
import { Link } from 'react-router-dom';
import { useCatalog } from "../../features/catalog/CatalogContext";

export default function Brand({ compact = false }) {
  const { settings } = useCatalog();
  const siteName = settings.site_name?.trim() || 'Hải Premium';
  const slogan = settings.slogan?.trim() || 'Premium Apps · Bản quyền giá rẻ';
  const goHomeTop = () => {
    window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  };

  return (
    <Link to="/" className={`brand ${compact ? 'brand--compact' : ''}`} aria-label={`${siteName} - Trang chủ`} onClick={goHomeTop}>
      <span className="brand__mark-wrap"><img src={assetUrl(settings.site_logo)||"/assets/brand-icon.svg"} alt="" className="brand__mark" /></span>
      <span className="brand__copy">
        <strong>{siteName}</strong>
        {!compact && <small>{slogan}</small>}
      </span>
    </Link>
  );
}
