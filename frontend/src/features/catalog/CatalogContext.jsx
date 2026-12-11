import { useLocation } from 'react-router-dom';
import { assetUrl } from '../../services/api/client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from "../../services/api/client";


const CatalogContext = createContext(null);

export function CatalogProvider({ children }) {
  const {pathname}=useLocation();
  const [products, setProducts] = useState([]);
  const [totalProducts, setTotalProducts] = useState(0);
  const [maxCatalogPrice,setMaxCatalogPrice] = useState(500000);
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);
  const [settings, setSettings] = useState({});
  const [error, setError] = useState('');

  const sortRef=useRef('featured');
  const reload = useCallback(async (options = {}) => {
    const id = ++requestId.current;
    if (!options.background) setLoading(true);
    setError('');
    try {
      const productPayload = await api.get('/products?limit=100&sort='+encodeURIComponent(sortRef.current)+'&facets=true');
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
    if (site.status === 'fulfilled') {const next=site.value.data||{};setSettings(next);const sort=next.catalog_sort||'featured';if(sortRef.current!==sort){sortRef.current=sort;void reload({background:true});}}
  }, [reload]);
  useEffect(() => {
    const siteName = settings.site_name?.trim() || 'Hải Premium';
    const slogan = settings.slogan?.trim() || 'Premium Apps';
    document.title = settings.seo_title || siteName + ' - ' + slogan;
    document.querySelector('meta[name="description"]')?.setAttribute(
      'content',
      settings.seo_description || settings.site_description || `${siteName} - ${slogan}`,
    );
    const upsert=(selector,tag,attrs)=>{let el=document.head.querySelector(selector);if(!el){el=document.createElement(tag);document.head.appendChild(el);}for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);};
    for(const rel of ['icon','apple-touch-icon'])upsert('link[rel="'+rel+'"]','link',{rel,href:assetUrl(settings.site_favicon||settings.site_logo)||'/assets/brand-icon.svg',type:settings.site_favicon||settings.site_logo?'':'image/svg+xml'});
    upsert('meta[name="robots"]','meta',{name:'robots',content:settings.seo_index==='false'||!['/','/products','/faq','/guide'].includes(pathname)&&!pathname.startsWith('/products/')&&!pathname.startsWith('/policy/')?'noindex, nofollow':'index, follow'});
    for(const [property,content] of [['og:title',document.title],['og:description',settings.seo_description||settings.site_description||slogan],['og:image',assetUrl(settings.seo_image||settings.site_logo)||new URL('/assets/brand-icon.svg',window.location.origin).href]])upsert('meta[property="'+property+'"]','meta',{property,content});
    if(settings.canonical_url)upsert('link[rel="canonical"]','link',{rel:'canonical',href:settings.canonical_url.replace(/\/$/,'')+pathname});
    else document.head.querySelector('link[rel="canonical"]')?.remove();
    document.documentElement.classList.toggle('hp-motion-disabled',settings.motion_enabled==='false');
  }, [settings,pathname]);
  useEffect(() => { let last = Date.now(); reload(); reloadContent(); const onFocus = () => { if (Date.now() - last > 60000) { last = Date.now(); reload({background:true});reloadContent(); } }; window.addEventListener('focus', onFocus); return () => { requestId.current++; window.removeEventListener('focus', onFocus); }; }, [reload, reloadContent]);

  const value = useMemo(() => ({ products, totalProducts, loading, error, reload, settings, reloadContent, maxCatalogPrice }), [products, totalProducts, loading, error, reload, settings, reloadContent, maxCatalogPrice]);
  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

export const useCatalog = () => {
  const context = useContext(CatalogContext);
  if (!context) throw new Error('useCatalog phải được dùng bên trong CatalogProvider');
  return context;
};
