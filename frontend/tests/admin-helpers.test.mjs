import test from 'node:test';
import assert from 'node:assert/strict';

import { toVnDateTimeLocal, toVnIsoString } from '../src/features/admin/shared/vnDateTime.js';

test('toVnDateTimeLocal converts UTC ISO timestamps to Asia/Ho_Chi_Minh datetime-local strings', () => {
  assert.equal(toVnDateTimeLocal('2026-12-10T17:30:00.000Z'), '2026-12-11T00:30');
  assert.equal(toVnDateTimeLocal('2026-12-11T05:15:00+07:00'), '2026-12-11T05:15');
  assert.equal(toVnDateTimeLocal(null), '');
  assert.equal(toVnDateTimeLocal('not-a-date'), '');
});

test('toVnIsoString handles both HH:mm and HH:mm:ss inputs safely without double seconds', () => {
  assert.equal(toVnIsoString('2026-12-11T09:05'), '2026-12-11T09:05:00+07:00');
  assert.equal(toVnIsoString('2026-12-11T09:05:30'), '2026-12-11T09:05:30+07:00');
  assert.equal(toVnIsoString('2026-12-11T09:05:30+07:00'), '2026-12-11T09:05:30+07:00');
  assert.equal(toVnIsoString(''), '');
});
