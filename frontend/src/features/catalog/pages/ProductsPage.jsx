import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import ProductCard from '../components/ProductCard';
import { api } from "../../../services/api/client";


const PAGE_SIZE = 12;
export default function ProductsPage() {
  const [visible,setVisible] = useState([]);
  const [total,setTotal] = useState(0);
  const [pageCount,setPageCount] = useState(1);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [reloadKey,setReloadKey] = useState(0);
  const reload = () => setReloadKey(v=>v+1);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');

  const currentPage = Math.min(page, pageCount);
  useEffect(() => {
    let active=true; setLoading(true); setError('');
    const params = new URLSearchParams();
    params.set('page', page); params.set('limit',PAGE_SIZE);
    if (query.trim()) params.set('q', query.trim());
    const timer = setTimeout(() => {
      api.get('/products?' + params.toString()).then(payload => {
        if (!active) return;
        setVisible(payload.data || []); setTotal(payload.pagination?.totalItems ?? payload.data.length);
        const pages = payload.pagination?.totalPages || 1; setPageCount(pages);
        if (page > pages) setPage(pages);
      }).catch(err => { if(active) {setError(err.message);setVisible([]);setTotal(0);} }).finally(()=>{if(active)setLoading(false);});
    }, 180);
    return () => { active=false; clearTimeout(timer); };
  }, [page,reloadKey,query]);

  return (
    <div className="page page--muted">
      <section className="catalog-hero">
        <div className="container">
          <span className="eyebrow">Kho tài khoản premium</span>
          <h1>Chọn công cụ phù hợp với bạn</h1>
          <p>Nhiều sản phẩm cho học tập, AI, sáng tạo và công việc — nhiều thời hạn, giá minh bạch.</p>
          <div className="catalog-search">
            <Search size={20} aria-hidden="true" />
            <input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} aria-label="Tìm sản phẩm" placeholder="Bạn đang tìm sản phẩm nào?" />
            {query && <button type="button" onClick={() => { setQuery(''); setPage(1); }} aria-label="Xóa tìm kiếm"><X size={18} /></button>}
          </div>
        </div>
      </section>

      <section className="section catalog-section">
        <div className="container catalog-layout">
          <div className="catalog-main">
            <div className="catalog-toolbar">
              <div>
                <h2>Tất cả sản phẩm</h2>
                {!loading && !error && <p>Có <strong>{total}</strong> sản phẩm</p>}
              </div>
            </div>

            {loading ? <div className="loading-panel">Đang tải sản phẩm...</div> : error ? (
              <div className="api-warning" role="alert">
                <span>{error}</span>
                <button type="button" onClick={reload}>Thử lại</button>
              </div>
            ) : visible.length > 0 ? (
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
                <h3>{query ? 'Không tìm thấy sản phẩm phù hợp' : 'Chưa có sản phẩm'}</h3>
                <p>{query ? 'Thử tìm bằng từ khóa khác.' : 'Hiện chưa có sản phẩm nào được mở bán.'}</p>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
