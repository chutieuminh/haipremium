function buildPageNumbers(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, idx) => idx + 1);
  const pages = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push('...');
  for (let p = start; p <= end; p += 1) pages.push(p);
  if (end < total - 1) pages.push('...');
  pages.push(total);
  return pages;
}

export function ServerPagination({ meta, loading, onPage }) {
  if (!meta || meta.totalPages <= 1) return null;
  const pages = buildPageNumbers(meta.page, meta.totalPages);
  return (
    <div className="pagination" role="navigation" aria-label="Phân trang">
      <button
        type="button"
        className="pagination__nav"
        disabled={loading || meta.page <= 1}
        onClick={() => onPage(meta.page - 1)}
      >
        Trước
      </button>
      <div className="pagination__pages">
        {pages.map((item, index) => (
          item === '...'
            ? <span key={`gap-${index}`} className="pagination__gap" aria-hidden="true">…</span>
            : (
              <button
                key={item}
                type="button"
                className={`pagination__page ${item === meta.page ? 'is-active' : ''}`}
                disabled={loading || item === meta.page}
                aria-current={item === meta.page ? 'page' : undefined}
                onClick={() => onPage(item)}
              >
                {item}
              </button>
            )
        ))}
      </div>
      <span className="pagination__summary">
        Trang {meta.page}/{meta.totalPages} · {meta.totalItems} kết quả
      </span>
      <button
        type="button"
        className="pagination__nav"
        disabled={loading || meta.page >= meta.totalPages}
        onClick={() => onPage(meta.page + 1)}
      >
        Sau
      </button>
    </div>
  );
}
