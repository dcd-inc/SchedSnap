import test from 'node:test';
import assert from 'node:assert/strict';
import { createDesignDownloads } from '../server/designDownloads.js';
import { createDownloadsHandler } from '../api/downloads.js';
import { sortTemplatesByLikes } from '../src/utils/sortTemplatesByLikes.js';

function createMockDb(handler) {
  return async (strings, ...values) => handler(strings.join('?').replace(/\s+/g, ' ').trim(), values);
}

test('downloads count every save separately and keep designs separate', async () => {
  const store = createDesignDownloads({ env: {} });
  assert.deepEqual(await store.read(['one', 'two']), { one: 0, two: 0 });
  assert.equal(await store.record('one'), 1);
  assert.equal(await store.record('one'), 2);
  assert.deepEqual(await store.read(['one', 'two']), { one: 2, two: 0 });
});

test('device counts are isolated, totals include every device, and older totals remain unassigned', async () => {
  const store = createDesignDownloads({ env: {} });
  await store.record('one');
  await store.record('one');
  await store.record('one', 'mobile');
  await store.record('one', 'mobile');
  await store.record('one', 'tablet');
  await store.record('two', 'laptop');
  assert.deepEqual(await store.read(['one', 'two']), { one: 5, two: 1 });
  const summary = await store.summary(['one', 'two']);
  assert.deepEqual(summary.downloads, { one: 5, two: 1 });
  assert.deepEqual(summary.unassigned, { one: 2, two: 0 });
  assert.equal(summary.byDevice.mobile.one, 2);
  assert.equal(summary.byDevice.tablet.one, 1);
  assert.equal(summary.byDevice.laptop.two, 1);
  assert.deepEqual(await store.read(['one', 'two'], 'mobile'), { one: 2, two: 0 });
  assert.deepEqual(await store.read(['one', 'two'], 'laptop'), { one: 0, two: 1 });
  await assert.rejects(store.record('one', 'unknown'));
});

test('Supabase writes use a device-specific key and old rows stay unassigned', async () => {
  const queries = [];
  const db = createMockDb((query, values) => {
    queries.push({ query, values });
    if (query.startsWith('insert into schedsnap_app.design_downloads')) return [{ count: 2 }];
    return [
      { design_id: 'one', device: '', count: '10' },
      { design_id: 'one', device: 'mobile', count: '2' },
      { design_id: 'one', device: 'tablet', count: '1' },
    ];
  });
  const store = createDesignDownloads({ env: { SUPABASE_DB_URL: 'postgres://example' }, db });
  assert.equal(await store.record('one', 'mobile'), 2);
  assert.deepEqual(queries[0].values, ['one', 'mobile']);
  assert.match(queries[0].query, /on conflict \(design_id, device\) do update/i);
  const summary = await store.summary(['one']);
  assert.equal(summary.downloads.one, 13);
  assert.equal(summary.byDevice.laptop.one, 0);
  assert.equal(summary.byDevice.mobile.one, 2);
  assert.equal(summary.unassigned.one, 10);
});

test('download API requires a valid device and refuses unsupported design/device pairs', async () => {
  const counts = createDesignDownloads({ env: {} });
  const handler = createDownloadsHandler({ env: {}, downloads: counts, limiter: { allow: async () => true } });
  const reply = () => ({ setHeader() {}, status(code) { this.code = code; return this; }, json(data) { this.data = data; } });
  for (const device of [undefined, 'desktop', 'mobile:tablet']) {
    const response = reply();
    await handler({ method: 'POST', headers: {}, body: { id: 'one', device } }, response);
    assert.equal(response.code, 400);
  }
  const response = reply();
  await handler({ method: 'POST', headers: { origin: 'https://example.com', host: 'example.com', 'content-type': 'application/json' }, body: { id: 'hxh-gon-manga', device: 'tablet' } }, response);
  assert.equal(response.code, 400);
});

test('production requires persistent storage and increments atomically', async () => {
  await assert.rejects(createDesignDownloads({ env: { NODE_ENV: 'production' } }).record('one'));
  const queries = [];
  const db = createMockDb((query, values) => {
    queries.push({ query, values });
    if (query.startsWith('insert into schedsnap_app.design_downloads')) return [{ count: '3' }];
    return [{ design_id: 'one', device: '', count: '3' }];
  });
  const store = createDesignDownloads({ env: { SUPABASE_DB_URL: 'postgres://example' }, db });
  assert.equal(await store.record('one'), 3);
  assert.deepEqual(queries[0].values, ['one', '']);
  assert.match(queries[0].query, /schedsnap_app\.design_downloads/);
  assert.deepEqual(await store.read(['one', 'two']), { one: 3, two: 0 });
  assert.deepEqual(queries[1].values, [['one', 'two']]);
});

test('sort by hearts, downloads, and release date without mutating catalog', () => {
  const templates = [{ id: 'old', publishedAt: '2025-01-01' }, { id: 'new', publishedAt: '2026-01-01' }];
  const ids = sort => sortTemplatesByLikes(templates, { old: { count: 2 } }, sort, { new: 4 }).map(t => t.id);
  assert.deepEqual(ids('likes'), ['old', 'new']);
  assert.deepEqual(ids('downloads'), ['new', 'old']);
  assert.deepEqual(ids('newest'), ['new', 'old']);
  assert.deepEqual(ids('oldest'), ['old', 'new']);
  assert.equal(templates[0].id, 'old');
});

test('download endpoint validates origin, design status, and rate limits', async () => {
  let writes = 0;
  let allowed = true;
  const handler = createDownloadsHandler({
    env: { CLOUDINARY_CLOUD_NAME: 'test', CLOUDINARY_API_KEY: 'key', CLOUDINARY_API_SECRET: 'secret' },
    store: { read: async () => ({ templates: [{ id: 'live', status: 'published' }, { id: 'hidden', status: 'hidden' }] }) },
    downloads: { record: async (id, device) => { assert.equal(device, 'mobile'); return ++writes; }, read: async (ids, device) => { assert.equal(device, 'mobile'); return Object.fromEntries(ids.map(id => [id, 0])); } },
    limiter: { allow: async () => allowed },
  });
  async function send(id, origin = 'https://example.com', method = 'POST') {
    const response = { setHeader() {}, status(code) { this.code = code; return this; }, json(data) { this.data = data; return this; } };
    await handler({ method, url: '/api/downloads?device=mobile', headers: { host: 'example.com', origin, 'content-type': 'application/json' }, body: { id, device: 'mobile' } }, response);
    return response;
  }
  assert.equal((await send('live')).code, 200);
  assert.equal((await send('live', 'https://other.com')).code, 403);
  assert.equal((await send('hidden')).code, 404);
  assert.equal((await send('../invalid')).code, 400);
  const listing = (await send(undefined, undefined, 'GET')).data;
  assert.equal(listing.device, 'mobile');
  assert.equal(listing.downloads.live, 0);
  assert.equal(listing.downloads.hidden, undefined);
  assert.equal(Object.keys(listing.downloads).filter(id => id.startsWith('print-')).length, 400);
  allowed = false;
  assert.equal((await send('live')).code, 429);
  assert.equal(writes, 1);
});
