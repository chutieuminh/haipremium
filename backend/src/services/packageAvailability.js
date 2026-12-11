import { Op } from 'sequelize';
import { Category, Product, ProductPackage } from '../models.js';
import { AppError } from '../common/http.js';
import { packageWarrantyMode } from '../common/serializers.js';

export function packageSnapshot(pkg) {
  return {
    unitCostSnapshot: pkg.costPrice ?? null,
    durationSnapshot: pkg.duration ?? null,
    warrantyDaysSnapshot: pkg.warrantyDays ?? null,
    warrantyModeSnapshot: packageWarrantyMode(pkg),
  };
}

// Recheck actual component availability at checkout, not the old combo description.
export async function assertAvailableComponents(pkg, transaction) {
  const components = pkg.components;
  if (components == null || (Array.isArray(components) && !components.length)) return;
  if (!Array.isArray(components)) throw new AppError('Combo không hợp lệ.', 422);
  const ids = [...new Set(components.map(item => Number(item?.packageId)))].sort((a,b) => a-b);
  if (ids.some(id => !Number.isSafeInteger(id) || id < 1)) throw new AppError('Combo chứa gói không hợp lệ.', 422);
  const available = await ProductPackage.findAll({
    where: { id: ids, isActive: true },
    include: [{ model: Product, as: 'product', required: true, where: { status: 'active' },
      include: [{ model: Category, as: 'category', required: true, where: { isActive: true } }] }],
    transaction,
    ...(transaction && { lock: transaction.LOCK.UPDATE }),
    order: [['id', 'ASC']],
  });
  if (available.length !== ids.length || available.some(item => item.components?.length || Number(item.productId) === Number(pkg.productId)))
    throw new AppError('Combo có gói thành phần không còn khả dụng.', 422);
}


export async function assertNoActiveComboDependencies(packageIds, transaction, excludeProductId) {
  if (!packageIds.length) return;
  const ids = new Set(packageIds.map(Number));
  const combos = await ProductPackage.findAll({
    where: { isActive: true, components: { [Op.ne]: null },
      ...(excludeProductId != null && { productId: { [Op.ne]: excludeProductId } }) },
    include: [{ model: Product, as: 'product', attributes: [], required: true, where: { status: 'active' } }],
    transaction,
    ...(transaction && { lock: transaction.LOCK.UPDATE }),
  });
  if (combos.some(combo => Array.isArray(combo.components) && combo.components.some(c => ids.has(Number(c.packageId)))))
    throw new AppError('Gói đang được sử dụng trong combo đang bán. Hãy cập nhật combo trước.', 409);
}
