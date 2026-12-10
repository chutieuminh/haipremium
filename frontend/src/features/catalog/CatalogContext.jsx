import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from "../../services/api/client";


const CatalogContext = createContext(null);

export function CatalogProvider({ children }) {
  const [products, setProducts] = useState([]);
  const [totalProducts, setTotalProducts] = useState(0);
  const [maxCatalogPrice,setMaxCatalogPrice] = useState(500000);
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);
  const [settings, setSettings] = useState({});
  const [error, setError] = useState('');

  const reload = useCallback(async (options = {}) => {
    const id = ++requestId.current;
    if (!options.background) setLoading(true);
    setError('');
    try {
      const productPayload = await api.get('/products?limit=100&sort=featured&facets=true');
      if (requestId.current !== id) return;
      setProducts(productPayload.data);
      setTotalProducts(productPayload.pagination?.totalItems ?? productPayload.data.length);
      setMaxCatalogPrice(Math.max(500000, Number(productPayload.pagination?.maxCatalogPrice || 0), ...productPayload.data.map(p => Number(p.price)||0)));
    } catch (err) {
      if (requestId.current !== id) return;
      setError(err.message || 'Không thể tải dữ liệu từ máy chủ.');
      if (!options.background) setProducts([]);
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  }, []);

  const reloadContent = useCallback(async () => {
    const [site] = await Promise.allSettled([api.get('/settings/public')]);
    if (site.status === 'fulfilled') setSettings(site.value.data || {});
  }, []);
  useEffect(() => {
    const siteName = settings.site_name?.trim() || 'Hải Premium';
    const slogan = settings.slogan?.trim() || 'Premium Apps';
    document.title = `${siteName} — ${slogan}`;
    document.querySelector('meta[name="description"]')?.setAttribute(
      'content',
      `${siteName} - ${slogan}, giao nhanh và hỗ trợ tận tâm.`,
    );
  }, [settings.site_name, settings.slogan]);
  useEffect(() => { let last = Date.now(); reload(); reloadContent(); const onFocus = () => { if (Date.now() - last > 60000) { last = Date.now(); reload({background:true}); } }; window.addEventListener('focus', onFocus); return () => { requestId.current++; window.removeEventListener('focus', onFocus); }; }, [reload, reloadContent]);

  const value = useMemo(() => ({ products, totalProducts, loading, error, reload, settings, reloadContent, maxCatalogPrice }), [products, totalProducts, loading, error, reload, settings, reloadContent, maxCatalogPrice]);
  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

export const useCatalog = () => {
  const context = useContext(CatalogContext);
  if (!context) throw new Error('useCatalog phải được dùng bên trong CatalogProvider');
  return context;
};
