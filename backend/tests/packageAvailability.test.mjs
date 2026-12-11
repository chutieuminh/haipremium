import test from 'node:test';
import assert from 'node:assert/strict';
import { ProductPackage } from '../src/models.js';
import { assertAvailableComponents, assertNoActiveComboDependencies, packageSnapshot } from '../src/services/packageAvailability.js';

test('purchase snapshots preserve duration and zero warranty', () => {
  assert.deepEqual(packageSnapshot({ duration: '12 months', warrantyDays: 0, warrantyMode: 'none' }),
    { unitCostSnapshot: null, durationSnapshot: '12 months', warrantyDaysSnapshot: 0, warrantyModeSnapshot: 'none' });
});
test('combo checkout rejects missing, inactive or nested components', async t => {
  const tx = { LOCK: { UPDATE: 'UPDATE' } };
  let rows = [{ id: 1, productId: 10 }];
  t.mock.method(ProductPackage, 'findAll', async opts => {
    assert.equal(opts.lock, tx.LOCK.UPDATE);
    assert.equal(opts.where.isActive, true);
    return rows;
  });
  const combo = { productId: 12, components: [{ packageId: 1 }, { packageId: 2 }] };
  await assert.rejects(assertAvailableComponents(combo, tx), { statusCode: 422 });
  rows = [{ id: 1, productId: 10 }, { id: 2, productId: 11, components: [{ packageId: 3 }] }];
  await assert.rejects(assertAvailableComponents(combo, tx), { statusCode: 422 });
  rows[1].components = null;
  await assert.doesNotReject(assertAvailableComponents(combo, tx));
});
test('active combo blocks disabling a component', async t => {
  t.mock.method(ProductPackage, 'findAll', async () => [{ components: [{ packageId: 4 }] }]);
  await assert.rejects(assertNoActiveComboDependencies([4]), { statusCode: 409 });
  await assert.doesNotReject(assertNoActiveComboDependencies([5]));
});
