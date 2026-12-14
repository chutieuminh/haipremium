export function getProductBadge(product) {
  if (!product?.badge) return null;
  const value = String(product.badge).trim().toLocaleLowerCase('vi-VN');

  if (value === 'hot' || value === 'nổi bật') return { type: 'hot', label: 'HOT' };
  if (value === 'mới' || value === 'moi') return { type: 'new', label: 'Mới' };
  if (value === 'bán chạy' || value === 'ban chay') return { type: 'best-seller', label: 'Bán chạy' };

  return null;
}
