import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronDown, Filter, Search, SlidersHorizontal, X } from 'lucide-react';
import ProductCard from '../components/ProductCard';
import { useCatalog } from "../CatalogContext";
import { api } from "../../../services/api/client";


const PAGE_SIZE = 12;
const sortOptions = [
  ['default', 'Sắp xếp mặc định'],
  ['price-asc', 'Giá thấp đến cao'],
  ['price-desc', 'Giá cao đến thấp'],

  ['discount', 'Giảm nhiều nhất'],
];

export default function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const { maxCatalogPrice, settings } = useCatalog();
  const [visible,setVisible] = useState([]);
  const [total,setTotal] = useState(0);
  const [pageCount,setPageCount] = useState(1);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [reloadKey,setReloadKey] = useState(0);
  const reload = () => setReloadKey(v=>v+1);
  const [filterOpen, setFilterOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [page, setPage] = useState(1);
  const sortRef = useRef(null);

  const query = searchParams.get('q') || '';
  const sort = searchParams.get('sort') || (settings.catalog_sort==='featured'?'default':settings.catalog_sort) || 'default';

  const badgeParam = searchParams.get('badges') || '';
  const badgeFilters = useMemo(() => badgeParam.split(',').filter(Boolean), [badgeParam]);
  const onSale = searchParams.get('sale') === 'true';
  const ceiling = maxCatalogPrice || 500000;
  const rawMax = Number(searchParams.get('maxPrice') || ceiling);
  const maxPrice = Number.isFinite(rawMax) ? Math.max(0, Math.min(rawMax, ceiling)) : ceiling;
  const currentSortLabel = sortOptions.find(([value]) => value === sort)?.[1] || sortOptions[0][1];

  useEffect(() => {
    const closeSort = (event) => {
      if (!sortRef.current?.contains(event.target)) setSortOpen(false);
    };
    document.addEventListener('pointerdown', closeSort);
    return () => document.removeEventListener('pointerdown', closeSort);
  }, []);

  const setParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'all' || value === 'default' || value === false) next.delete(key);
    else next.set(key, value);
    setSearchParams(next);
    setPage(1);
  };

  const toggleBadgeFilter = (badge) => {
    const nextBadges = new Set(badgeFilters);
    if (nextBadges.has(badge)) nextBadges.delete(badge);
    else nextBadges.add(badge);
    setParam('badges', [...nextBadges].join(','));
  };

  const currentPage = Math.min(page, pageCount);
  const queryKey = searchParams.toString();
  useEffect(() => { setPage(1); }, [queryKey]);
  useEffect(() => {
    let active=true; setLoading(true); setError('');
    const params = new URLSearchParams(queryKey);
    params.set('page', page); params.set('limit',PAGE_SIZE);
    if(params.has('maxPrice'))params.set('maxPrice',maxPrice);
    params.delete('category');
    if (params.get('sort') === 'default') params.delete('sort');
    const timer = setTimeout(() => {
      api.get('/products?' + params.toString()).then(payload => {
        if (!active) return;
        setVisible(payload.data || []); setTotal(payload.pagination?.totalItems ?? payload.data.length);
        const pages = payload.pagination?.totalPages || 1; setPageCount(pages);
        if (page > pages) setPage(pages);
      }).catch(err => { if(active) {setError(err.message);setVisible([]);setTotal(0);} }).finally(()=>{if(active)setLoading(false);});
    }, 180);
    return () => { active=false; clearTimeout(timer); };
  }, [queryKey,page,reloadKey,maxPrice]);

  const clearFilters = () => {
    setSearchParams({});
    setPage(1);
  };

  return (
    <div className="page page--muted">
      <section className="catalog-hero">
        <div className="container">
          <span className="eyebrow">Kho tài khoản premium</span>
          <h1>Chọn công cụ phù hợp với bạn</h1>
          <p>Nhiều sản phẩm cho học tập, AI, sáng tạo và công việc — nhiều thời hạn, giá minh bạch.</p>
          <div className="catalog-search">
            <Search size={20} />
            <input
              value={query}
              onChange={(event) => setParam('q', event.target.value)}
              aria-label="Tìm sản phẩm" placeholder="Bạn đang tìm sản phẩm nào?"
            />
            {query && <button onClick={() => setParam('q', '')} aria-label="Xóa tìm kiếm"><X size={18} /></button>}
          </div>
        </div>
      </section>

      <section className="section catalog-section">
        <div className="container catalog-layout">
          <aside className={`catalog-filter ${filterOpen ? 'is-open' : ''}`}>
            <div className="catalog-filter__mobile-head mobile-only">
              <strong>Bộ lọc sản phẩm</strong>
              <button className="icon-button" onClick={() => setFilterOpen(false)}><X /></button>
            </div>

            <div className="filter-block">
              <h3>Khoảng giá</h3>
              <input
                className="price-range"
                type="range"
                min="0"
                max={ceiling}
                step="10000"
                value={maxPrice}
                onChange={(event) => setParam('maxPrice', event.target.value)}
              />
              <div className="range-labels"><span>0đ</span><strong>{maxPrice.toLocaleString('vi-VN')}đ</strong></div>
            </div>

            <div className="filter-block">
              <h3>Lựa chọn khác</h3>

              <label className="check-row">
                <input type="checkbox" checked={badgeFilters.includes('new')} onChange={() => toggleBadgeFilter('new')} />
                <span>Mới</span>
              </label>
              <label className="check-row">
                <input type="checkbox" checked={badgeFilters.includes('hot')} onChange={() => toggleBadgeFilter('hot')} />
                <span>HOT</span>
              </label>
              <label className="check-row">
                <input type="checkbox" checked={badgeFilters.includes('best-seller')} onChange={() => toggleBadgeFilter('best-seller')} />
                <span>Bán chạy</span>
              </label>
              <label className="check-row"><input type="checkbox" checked={onSale} onChange={e => setParam("sale", e.target.checked ? "true" : false)} /><span>Đang giảm giá</span></label>
            </div>

            <button className="button button--ghost button--block" onClick={clearFilters}>Xóa bộ lọc</button>
          </aside>

          {filterOpen && <div className="filter-backdrop mobile-only" onClick={() => setFilterOpen(false)} />}

          <div className="catalog-main">
            {error && <div className="api-warning" role="alert">{error} <button onClick={reload}>Thử lại</button></div>}
            <div className="catalog-toolbar">
              <div>
                <h2>Tất cả sản phẩm</h2>
                <p>Tìm thấy <strong>{total}</strong> sản phẩm phù hợp</p>
              </div>
              <div className={`sort-select ${sortOpen ? 'is-open' : ''}`} ref={sortRef}>
                <button type="button" className="sort-select__trigger" aria-expanded={sortOpen} onClick={() => setSortOpen((value) => !value)}>
                  <SlidersHorizontal size={17} />
                  <span>{currentSortLabel}</span>
                  <ChevronDown size={16} />
                </button>
                <div className="sort-select__menu">
                  {sortOptions.map(([value, label]) => (
                    <button
                      type="button"
                      key={value}
                      className={sort === value ? 'active' : ''}
                      onClick={() => {
                        setParam('sort', value);
                        setSortOpen(false);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <label className="sort-select-native">
                <SlidersHorizontal size={17} />
                <select value={sort} onChange={(event) => setParam('sort', event.target.value)}>
                  <option value="default">Sắp xếp mặc định</option>
                  <option value="price-asc">Giá thấp đến cao</option>
                  <option value="price-desc">Giá cao đến thấp</option>

                  <option value="discount">Giảm nhiều nhất</option>
                </select>
                <ChevronDown size={16} />
              </label>
            </div>

            <button className="button button--soft filter-mobile-toggle mobile-only" onClick={() => setFilterOpen(true)}>
              <Filter size={18} /> Bộ lọc
            </button>

            {loading ? <div className="loading-panel">Đang tải sản phẩm...</div> : visible.length > 0 ? (
              <>
                <div className="product-grid product-grid--catalog">
                  {visible.map((product) => <ProductCard key={product.id} product={product} />)}
                </div>
                {pageCount > 1 && (
                  <div className="pagination">
                    <button disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Trước</button>
                    {Array.from(new Set([1, ...Array.from({length:5},(_,index)=>currentPage-2+index).filter(n=>n>1&&n<pageCount),pageCount])).map((value) => (
                      <button key={value} className={currentPage === value ? 'active' : ''} onClick={() => setPage(value)}>{value}</button>
                    ))}
                    <button disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Sau</button>
                  </div>
                )}
              </>
            ) : (
              <div className="empty-state catalog-empty">
                <span className="empty-state__icon"><Search /></span>
                <h3>Không tìm thấy sản phẩm phù hợp</h3>
                <p>Thử thay đổi từ khóa hoặc khoảng giá.</p>
                <button className="button button--primary" onClick={clearFilters}>Xóa bộ lọc</button>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
