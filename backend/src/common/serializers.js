import { getUserPermissions, isSuperAdmin } from './permissions.js';

export const safeUser = (user) => ({
  id: user.id,
  fullName: user.fullName,
  email: user.email,
  phone: user.phone,
  avatar: user.avatar,
  role: user.role,
  status: user.status,
  googleLinked: Boolean(user.googleSubject),
  ...(user.role === 'admin'
    ? {
      isSuperAdmin: isSuperAdmin(user),
      adminPermissions: getUserPermissions(user),
    }
    : {}),
  createdAt: user.createdAt,
});

export const numberValue = (value) => Number(value || 0);

export function packageDisplayLabel(item) {
  return String(item.name ?? '');
}
export function packageWarrantyMode(item) {
  if(item.warrantyMode) return item.warrantyMode;
  if(!Number(item.warrantyDays)) return 'none';
  return /bảo hành\s+trọn\s+(gói|thời hạn)/i.test(item.name || '')?'full':'days';
}
export const serializePackage = (item, productName='') => ({
  id: item.id,
  name: item.name,
  label: packageDisplayLabel(item,productName),
  duration: item.duration,
  accountType:
    Array.isArray(item.components) && item.components.length
      ? "Combo nhiều sản phẩm"
      : item.accountType,
  description: item.description,
  components: Array.isArray(item.components) ? item.components : [],
  price: numberValue(item.salePrice),
  salePrice: numberValue(item.salePrice),
  originalPrice: numberValue(item.originalPrice),
  warrantyDays: item.warrantyDays,
  warrantyMode: packageWarrantyMode(item),
  sharedUsers: item.sharedUsers || '',
  sortOrder: Number(item.sortOrder || 0),
  isActive: item.isActive,
});

export const serializeProduct = (product, { includeReviews = false } = {}) => {
  const plain = product.get ? product.get({ plain: true }) : product;
  const packages = (plain.packages || [])
    .filter((item) => item.isActive !== false)
    .map(item=>serializePackage(item,plain.name))
    .sort((a,b)=>a.sortOrder-b.sortOrder || a.id-b.id);
  const minimumPackagePrice = packages.length
    ? Math.min(...packages.map((item) => item.price))
    : numberValue(plain.basePrice);
  const cheapest = packages
    .slice()
    .sort((a, b) => a.price - b.price || a.id - b.id)[0];
  const minimumOriginalPrice = cheapest
    ? cheapest.originalPrice
    : numberValue(plain.originalPrice);
  const category = plain.category || null;
  const result = {
    id: plain.id,
    name: plain.name,
    sortOrder: Number(plain.sortOrder || 0),
    slug: plain.slug,
    categoryDbId: plain.categoryId,
    categoryId: category?.code || plain.categoryId,
    category: category
      ? {
          id: category.id,
          code: category.code,
          name: category.name,
          slug: category.slug,
        }
      : null,
    shortDescription: plain.shortDescription,
    description: plain.description,
    logo: plain.logo,
    originalPrice: minimumOriginalPrice,
    price: minimumPackagePrice,
    basePrice: numberValue(plain.basePrice),
    status: plain.status,
    featured: Boolean(plain.isFeatured),
    isFeatured: Boolean(plain.isFeatured),
    isBestSeller: Boolean(plain.isBestSeller),
    warranty: plain.warrantyDescription,
    warrantyDescription: plain.warrantyDescription,
    usageInstructions: plain.usageInstructions,
    terms: plain.terms,
    features: Array.isArray(plain.features) ? plain.features : [],
    badge: plain.badge || null,
    soldCount: Number(plain.actualSoldCount ?? 0),
    viewCount: plain.viewCount,
    rating: numberValue(plain.averageRating),
    averageRating: numberValue(plain.averageRating),
    reviewCount: plain.reviewCount,
    packages,
    images: plain.images || [],
    createdAt: plain.createdAt,
  };
  if (includeReviews) result.reviews = plain.reviews || [];
  return result;
};

export const orderStatusLabels = {
  pending: "Chờ xác nhận",
  pending_payment: "Chờ xác nhận",
  payment_review: "Chờ xác nhận",
  paid: "Đang xử lý",
  processing: "Đang xử lý",
  completed: "Hoàn thành",
  cancelled: "Đã hủy",
  refunded: "Đã đóng",
};

export const serializeOrder = (
  order,
  { includeDeliveries = true, customer = false, includeFinancials = !customer } = {},
) => {
  const plain = order.get ? order.get({ plain: true }) : order;
  const orderDetails = { ...plain };
  if (customer) {
    delete orderDetails.telegramPending;
    delete orderDetails.telegramNextAttemptAt;
    delete orderDetails.telegramAttempts;
    delete orderDetails.extraCost;
    delete orderDetails.internalNote;
    delete orderDetails.user;
  }
  if (!includeFinancials) delete orderDetails.extraCost;
  const result = {
    ...orderDetails,
    subtotal: numberValue(plain.subtotal),
    discountAmount: numberValue(plain.discountAmount),
    total: numberValue(plain.total),
    statusLabel: orderStatusLabels[plain.orderStatus] || plain.orderStatus,
    items: (plain.items || []).map((item) => ({
      ...Object.fromEntries(Object.entries(item).filter(([key]) => includeFinancials || key !== 'unitCostSnapshot')),
      ...(!includeFinancials && item.package ? {package: customer ? serializePackage(item.package) : Object.fromEntries(Object.entries(item.package).filter(([key]) => key !== "costPrice"))} : {}),
      unitPrice: numberValue(item.unitPrice),
      lineTotal: numberValue(item.lineTotal),
      product: item.product ? serializeProduct(item.product) : undefined,
      deliveries: includeDeliveries ? item.deliveries || [] : undefined,
      review: item.review || item.Review || null,
    })),
  };
  return result;
};
