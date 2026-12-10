import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const code = (await readFile(new URL("../src/services/api/client.js", import.meta.url), 'utf8'))
  .replace('import.meta.env.VITE_API_URL', 'undefined');
const module = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
const { api, refreshAccessToken, invalidateSession, getAllPages, getAccessToken, assetUrl } = module;
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

test('concurrent refresh requests share one fetch', async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return json({ data: { accessToken: 'test-token' } }); };
  invalidateSession();
  await Promise.all([refreshAccessToken(), refreshAccessToken()]);
  assert.equal(calls, 1);
  assert.equal(getAccessToken(), 'test-token');
});
test('old refresh cannot restore token after logout', async () => {
  let resolve;
  globalThis.fetch = () => new Promise(r => { resolve = r; });
  invalidateSession();
  const result = refreshAccessToken();
  invalidateSession();
  resolve(json({ data: { accessToken: 'obsolete' } }));
  await assert.rejects(result);
  assert.equal(getAccessToken(), null);
});
test('pagination loads every page', async () => {
  globalThis.fetch = async url => {
    const page = Number(new URL(url, 'http://test').searchParams.get('page'));
    return json({ data: [page], pagination: { totalPages: 3 } });
  };
  const result = await getAllPages('/products?limit=100');
  assert.deepEqual(result.data, [1, 2, 3]);
});
test('simultaneous public catalog reads share a request but later reads stay fresh', async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return json({data:[calls]}); };
  const [first, second] = await Promise.all([api.get('/products?limit=100'), api.get('/products?limit=100')]);
  assert.deepEqual(first, second);
  assert.equal(calls, 1);
  await api.get('/products?limit=100');
  assert.equal(calls, 2);
});
test('asset URL uses relative upload paths in development and production proxy', () => {
  assert.equal(assetUrl('/uploads/products/logo.jpg'), '/uploads/products/logo.jpg');
  assert.equal(assetUrl('/assets/logos/chatgpt.png'), '/logo/chatgpt-logo.jpg');
  assert.equal(assetUrl('/assets/logos/duolingo.png'), '/assets/brand-icon.svg');
  assert.equal(assetUrl('/assets/brand-logo.svg'), '/assets/brand-icon.svg');
});

test('original catalog uploads resolve to bundled logos', async () => {
  const filenames = [...code.matchAll(/"([a-f0-9-]{36}\.(?:jpg|png))": "\/logo\//g)].map(match => match[1]);
  assert.equal(filenames.length, 10);
  for (const filename of filenames) {
    const path = `/uploads/products/${filename}`;
    const mapped = assetUrl(path);
    assert.ok(mapped.startsWith('/logo/'));
    assert.equal(assetUrl(`http://localhost:5050${path}`), mapped);
    assert.ok((await readFile(new URL(mapped.slice(1), new URL('../public/', import.meta.url)))).length > 0);
  }
  assert.equal(assetUrl('/uploads/products/aedde6f9-1583-4393-9b9b-2642c5923678.jpg'), '/logo/chatgpt-logo.jpg');
  assert.equal(assetUrl('/uploads/products/69cbaee9-10f0-4d5d-97e1-94f62ca2ff65.png'), '/logo/bundle-logo.png');
});
