import test from 'node:test';
import assert from 'node:assert/strict';
import { paginateRows } from '../src/features/admin/shared/pagination.js';

test('admin filters and sorts across the complete result before pagination', () => {
  const items = Array.from({ length: 65 }, (_, i) => ({ id: i + 1, active: i >= 30 }));
  const filtered = items.filter(item => item.active).sort((a,b) => b.id-a.id);
  assert.equal(paginateRows(filtered, 1).rows[0].id, 65);
  assert.equal(paginateRows(filtered, 1).rows.length, 30);
  assert.deepEqual(paginateRows(filtered, 2).rows.map(row=>row.id), [35,34,33,32,31]);
  assert.equal(paginateRows(filtered, 4).current, 2);
  assert.equal(paginateRows([], 4).current, 1);
});
