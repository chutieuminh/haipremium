import test from 'node:test';
import assert from 'node:assert/strict';
import { newRequestId } from "../src/shared/utils/requestId.js";
test('checkout UUID uses secure random fallback in non-secure browser contexts', () => {
  const random = { getRandomValues: bytes => { bytes.fill(255); return bytes; } };
  assert.equal(newRequestId(random), 'ffffffff-ffff-4fff-bfff-ffffffffffff');
  assert.equal(newRequestId({}), null);
});
