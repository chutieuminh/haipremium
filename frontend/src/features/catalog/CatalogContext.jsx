import { useLocation } from 'react-router-dom';
import { assetUrl } from '../../services/api/client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, getAllPages } from "../../services/api/client";


const CatalogContext = createContext(null);
const CATALOG_FRESH_MS = 60_000;

export function CatalogProvider({ children }) {
  const { pathname } = useLocation();
  const route = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  const needsProducts = ['/', '/products', '/cart', '/checkout', '/account', '/services', '/renew'].includes(route)
    || route.startsWith('/products/');
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const catalogRequest = useRef(null);
  const settingsRequest = useRef(null);
  const catalogLoadedAt = useRef(0);
  const [settings, setSettings] = useState({});
  const [error, setError] = useState('');

  const reload = useCallback(({ background = false, reusePending = false } = {}) => {
    if (reusePending && catalogRequest.current) return catalogRequest.current;
    if (!background) setLoading(true);
    setError('');
    const request = getAllPages('/products?limit=100')
      .then(({ data }) => {
        if (catalogRequest.current !== request) return;
        catalogLoadedAt.current = Date.now();
        setProducts(data);
      })
      .catch((err) => {
        if (catalogRequest.current !== request) return;
        setError(err.message || 'Không thể tải dữ liệu từ máy chủ.');
        if (!background) {
          catalogLoadedAt.current = 0;
          setProducts([]);
        }
      })
      .finally(() => {
        if (catalogRequest.current !== request) return;
        catalogRequest.current = null;
        setLoading(false);
      });
    catalogRequest.current = request;
    return request;
  }, []);

  const ensureProducts = useCallback(() => {
    const lastLoad = catalogLoadedAt.current;
    if (!lastLoad || Date.now() - lastLoad >= CATALOG_FRESH_MS) {
      return reload({ background: Boolean(lastLoad), reusePending: true });
    }
  }, [reload]);

  const reloadContent = useCallback(({ reusePending = false } = {}) => {
    if (reusePending && settingsRequest.current) return settingsRequest.current;
    const request = api.get('/settings/public')
      .then(({ data }) => {
        if (settingsRequest.current === request) setSettings(data || {});
      }, () => {})
      .finally(() => {
        if (settingsRequest.current === request) settingsRequest.current = null;
      });
    settingsRequest.current = request;
    return request;
  }, []);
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
    upsert('meta[name="robots"]','meta',{name:'robots',content:settings.seo_index==='false'||!['/','/products'].includes(pathname)&&!pathname.startsWith('/products/')?'noindex, nofollow':'index, follow'});
    for(const [property,content] of [['og:title',document.title],['og:description',settings.seo_description||settings.site_description||slogan],['og:image',assetUrl(settings.seo_image||settings.site_logo)||new URL('/assets/brand-icon.svg',window.location.origin).href]])upsert('meta[property="'+property+'"]','meta',{property,content});
    if(settings.canonical_url)upsert('link[rel="canonical"]','link',{rel:'canonical',href:settings.canonical_url.replace(/\/$/,'')+pathname});
    else document.head.querySelector('link[rel="canonical"]')?.remove();
    document.documentElement.classList.toggle('hp-motion-disabled',settings.motion_enabled==='false');
  }, [settings,pathname]);
  useEffect(() => {
    let lastRefresh = Date.now();
    void reloadContent({ reusePending: true });
    const onFocus = () => {
      if (Date.now() - lastRefresh >= CATALOG_FRESH_MS) {
        lastRefresh = Date.now();
        void reloadContent({ reusePending: true });
      }
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [reloadContent]);

  useEffect(() => {
    if (!needsProducts) return undefined;
    void ensureProducts();
    window.addEventListener('focus', ensureProducts);
    return () => window.removeEventListener('focus', ensureProducts);
  }, [needsProducts, ensureProducts]);

  const value = useMemo(() => ({
    products, loading, blockingLoad: needsProducts && loading, error,
    reload, ensureProducts, settings, reloadContent,
  }), [products, loading, needsProducts, error, reload, ensureProducts, settings, reloadContent]);
  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

export const useCatalog = () => {
  const context = useContext(CatalogContext);
  if (!context) throw new Error('useCatalog phải được dùng bên trong CatalogProvider');
  return context;
};
