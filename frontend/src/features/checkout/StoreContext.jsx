import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { api } from "../../services/api/client";
import { useAuth } from "../auth/AuthContext";
import { useCatalog } from "../catalog/CatalogContext";

const StoreContext = createContext(null);
const readGuest = () => {
  try {
    const data = JSON.parse(localStorage.getItem('hp_guest_selection_v2') || '[]');
    return Array.isArray(data) ? data.slice(0, 1).filter(item => Number.isInteger(Number(item.packageId)) && Number(item.quantity) > 0) : [];
  } catch { return []; }
};
const writeGuest = (items) => {
  try { localStorage.setItem('hp_guest_selection_v2', JSON.stringify(items)); } catch { /* Storage may be disabled. */ }
};

export function StoreProvider({ children }) {
  const { user, loading } = useAuth();
  return <StoreSession key={loading ? 'loading' : user?.id ?? 'guest'} user={user} authLoading={loading}>{children}</StoreSession>;
}

function StoreSession({ children, user, authLoading }) {
  const { error: catalogError, loading: catalogLoading, products } = useCatalog();
  const [cart, setCart] = useState(() => user || authLoading ? [] : readGuest());
  const [toast, setToast] = useState(null);
  const [syncError, setSyncError] = useState('');
  const [syncing, setSyncing] = useState(Boolean(user || authLoading));
  const busy = useRef(false);
  const mounted = useRef(true);
  const timer = useRef(null);
  const notify = useCallback((message, type = 'success') => {
    if (!mounted.current) return;
    setToast({ message, type, id: Date.now() });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), type === 'error' ? 6500 : 3000);
  }, []);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; clearTimeout(timer.current); }; }, []);

  const store = (items) => {
    if (!mounted.current) return;
    setCart(items);
    if (!user && !authLoading) writeGuest(items);
  };
  const run = async (action) => {
    if (busy.current || authLoading) return false;
    busy.current = true;
    setSyncing(true);
    try { await action(); return true; }
    catch (err) { notify(err.message || 'Không thể cập nhật đơn hàng.', 'error'); return false; }
    finally { busy.current = false; if (mounted.current) setSyncing(false); }
  };
  const refreshRemoteState = () => user && run(async () => {
    setSyncError('');
    let payload;
    try { payload = await api.get('/cart', { auth: true }); } catch (e) { setSyncError(e.message); throw e; }
    if (!mounted.current) return;
    setCart(payload.data);
    const guest = readGuest()[0];
    if (guest) {
      try {
      // The server validates the selected package before replacing a different selection.
      const existing = payload.data.find(item => String(item.packageId) === String(guest.packageId));
      const next = existing
        ? await api.put('/cart/items/' + existing.id, { quantity: guest.quantity }, { auth: true })
        : await api.post('/cart/items', { packageId: guest.packageId, quantity: guest.quantity }, { auth: true });
      if (mounted.current) { setCart(next.data); writeGuest([]); }
      } catch (err) {
        if (mounted.current && [404,422].includes(err.status)) { writeGuest([]); notify('Lựa chọn trước khi đăng nhập không còn khả dụng. Đã giữ lựa chọn trên tài khoản.', 'error'); }
        else if (mounted.current) { setSyncError('Chưa đồng bộ được lựa chọn: ' + err.message); throw err; }
      }
    }
  });
  useEffect(() => { if (user) refreshRemoteState(); }, [user?.id]);
  // Reconcile a guest selection with the latest actual catalog.
  useEffect(() => {
    if (user || authLoading || catalogLoading || catalogError) return;
    const old = readGuest()[0];
    if (!old) return;
    let active = true;
    const reconcile = product => {
      if(!active || readGuest()[0]?.packageId !== old.packageId) return;
      const pkg = product?.packages?.find(p => String(p.id) === String(old.packageId));
      if (!pkg) { store([]); return; }
      store([{ ...old, price: pkg.price, quantity: Math.min(old.quantity, 99) }]);
    };
    const product = products.find(p => p.id === old.productId);
    if (product) reconcile(product);
    else if(old.slug) api.get('/products/' + encodeURIComponent(old.slug)).then(p=>reconcile(p.data)).catch(err=>{if(err.status===404)reconcile(null)});
    return () => {active=false;};
  }, [products, catalogLoading, catalogError]);

  const addToCart = (product, pkg = product.packages?.[0], quantity = 1) => {
    if (catalogError || catalogLoading) { notify('Chưa thể xác minh sản phẩm. Vui lòng thử lại.', 'error'); return Promise.resolve(false); }
    const available = 99;
    if (!pkg || !Number.isInteger(Number(pkg.id)) || !Number.isInteger(quantity) || quantity < 1 || quantity > available) {
      notify('Gói hoặc số lượng không khả dụng.', 'error'); return Promise.resolve(false);
    }
    return run(async () => {
      if (user) {
        const existing = cart.find(item => String(item.packageId) === String(pkg.id));
        const payload = existing
          ? await api.put('/cart/items/' + existing.id, { quantity }, { auth: true })
          : await api.post('/cart/items', { packageId: pkg.id, quantity }, { auth: true });
        store(payload.data);
      } else {
        store([{ key: `guest-${pkg.id}`, productId: product.id, slug: product.slug, name: product.name, logo: product.logo, packageId: pkg.id, packageLabel: pkg.label || pkg.name, accountType: pkg.accountType, components: pkg.components || [], price: pkg.price ?? pkg.salePrice, quantity }]);
      }
    });
  };
  const updateQuantity = (key, quantity) => {
    const item = cart.find(e => e.key === key);
    if (!item || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) return Promise.resolve(false);
    return run(async () => {
      if (user) store((await api.put('/cart/items/' + item.id, { quantity }, { auth: true })).data);
      else store(cart.map(e => e.key === key ? { ...e, quantity } : e));
    });
  };
  const clearCart = () => run(async () => {
    if (user) store((await api.delete('/cart', { auth: true })).data);
    else store([]);
  });
  const removeFromCart = (key) => {
    const item = cart.find(e => e.key === key);
    if (!item) return Promise.resolve(false);
    return run(async () => {
      if (user) store((await api.delete('/cart/items/' + item.id, { auth: true })).data);
      else store([]);
    });
  };
  const cartCount = cart.reduce((sum, item) => sum + Number(item.quantity), 0);
  const cartTotal = cart.reduce((sum, item) => sum + Number(item.price) * Number(item.quantity), 0);
  return <StoreContext.Provider value={{ cart, toast, syncing, syncError, setCart: store, addToCart, updateQuantity, removeFromCart, clearCart, cartCount, cartTotal, notify, refreshRemoteState }}>{children}</StoreContext.Provider>;
}
export const useStore = () => {
  const context = useContext(StoreContext);
  if (!context) throw new Error('useStore requires StoreProvider');
  return context;
};
