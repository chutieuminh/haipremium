export function paginateRows(items, page = 1, size = 30) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.max(1, Math.min(page, pages));
  return { pages, current, rows: items.slice((current - 1) * size, current * size) };
}
