import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createDesignLikes } from '../server/designLikes.js';
import { createLikesHandler } from '../api/likes.js';

const time = Date.parse('2026-10-12T12:00:00Z');
const request = (body, cookie, extra = {}) => ({
  method: body ? 'POST' : 'GET', url: '/api/likes', body,
  headers: { host: 'localhost:5173', origin: 'http://localhost:5173', 'content-type': 'application/json', cookie, ...extra },
  socket: { remoteAddress: '203.0.113.1' },
});
const response = () => ({ headers: {}, setHeader(key, value) { this.headers[key] = value; }, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });
const env = { SUPABASE_DB_URL: 'postgres://example', IMPORT_LIMIT_SECRET: 'test-secret', VERCEL: '1' };

function createMockDb(handler) {
  return async (strings, ...values) => handler(strings.join('?').replace(/\s+/g, ' ').trim(), values);
}

test('browsing does not set a cookie; first interaction confirms cookies before counting', async () => {
  const handler = createLikesHandler({ env: {} });
  async function call(req) { const res = response(); await handler(req, res); return res; }
  const browse = await call(request());
  const id = Object.keys(browse.body.likes)[0];
  assert.equal(browse.code, 200);
  assert.equal(browse.body.identified, false);
  assert.equal(browse.headers['Set-Cookie'], undefined);
  assert.deepEqual(browse.body.likes[id], { count: 0, liked: false });
  assert.equal((await call(request({ id, liked: true }))).code, 428);
  const identify = await call(request({ action: 'identify' }));
  const cookie = identify.headers['Set-Cookie'].split(';')[0];
  assert.match(identify.headers['Set-Cookie'], /HttpOnly; SameSite=Strict; Max-Age=31536000/);
  assert.deepEqual((await call(request({ id, liked: true }, cookie))).body, { id, count: 1, liked: true });
  assert.equal((await call(request({ action: 'identify' }, cookie))).headers['Set-Cookie'], undefined);
  const revisit = await call(request(undefined, cookie));
  assert.deepEqual(revisit.body.likes[id], { count: 1, liked: true });
  assert.equal((await call(request())).body.likes[id].count, 1);
});

test('concurrent repeat likes are idempotent; browsers are independent and can unlike', async () => {
  const likes = createDesignLikes({ env: {}, now: () => time });
  const first = likes.identity(request(undefined, likes.cookie().split(';')[0]));
  const second = likes.identity(request(undefined, likes.cookie().split(';')[0]));
  assert.notEqual(first, second);
  await Promise.all(Array.from({ length: 12 }, () => likes.write('design', first, true)));
  assert.deepEqual(await likes.read(['design'], first), { design: { count: 1, liked: true } });
  assert.deepEqual(await likes.write('design', second, true), { count: 2, liked: true });
  await Promise.all(Array.from({ length: 12 }, () => likes.write('design', first, false)));
  assert.deepEqual(await likes.read(['design'], first), { design: { count: 1, liked: false } });
});

test('cookie signatures reject forgery and expiry; production cookies are secure', () => {
  let clock = time;
  const likes = createDesignLikes({ env, now: () => clock });
  const raw = likes.cookie();
  const cookie = raw.split(';')[0];
  assert.match(raw, /; Secure$/);
  assert.ok(likes.identity(request(undefined, cookie)));
  assert.equal(likes.identity(request(undefined, cookie.replace(/=./, '=z'))), null);
  assert.equal(createDesignLikes({ env: { ...env, IMPORT_LIMIT_SECRET: 'other-secret' }, now: () => clock }).identity(request(undefined, cookie)), null);
  clock += 31536000 * 1000;
  assert.equal(likes.identity(request(undefined, cookie)), null);
});

test('existing signed browser cookies retain their identity', () => {
  const id = 'a'.repeat(32);
  const value = `${id}.${Math.floor(time / 1000) + 31536000}`;
  const signature = createHmac('sha256', env.IMPORT_LIMIT_SECRET).update(`schedsnap-likes:${value}`).digest('base64url');
  const likes = createDesignLikes({ env, now: () => time });
  assert.equal(likes.identity(request(undefined, `schedsnap_likes=${value}.${signature}`)), id);
  assert.match(likes.identity(request(undefined, likes.cookie().split(';')[0])), /^v2:[a-f0-9]{32}$/);
});

test('API rejects cross-origin writes, bad input, and unpublished IDs without votes', async () => {
  let writes = 0;
  const handler = createLikesHandler({ env: {}, likes: { identity: () => 'browser', allow: async () => true, write: async () => writes++ } });
  const cases = [
    [request({ id: 'x', liked: true }, '', { origin: 'https://other.test' }), 403],
    [request({ id: 'x', liked: true }, '', { 'content-type': 'text/plain' }), 415],
    [request({ id: 'x', liked: 1 }), 400],
    [request({ id: '../x', liked: true }), 400],
    [request({ id: 'missing-template', liked: true }), 404],
    [{ ...request(), method: 'DELETE' }, 405],
  ];
  for (const [req, code] of cases) { const res = response(); await handler(req, res); assert.equal(res.code, code); }
  assert.equal(writes, 0);
  const cloudEnv = { CLOUDINARY_CLOUD_NAME: 'test', CLOUDINARY_API_KEY: 'key', CLOUDINARY_API_SECRET: 'secret' };
  const hidden = createLikesHandler({ env: cloudEnv, store: { read: async () => ({ templates: [{ id: 'hidden', status: 'hidden' }] }) }, likes: { identity: () => 'browser', allow: async () => true } });
  const res = response(); await hidden(request({ id: 'hidden', liked: true }), res); assert.equal(res.code, 404);
});

test('rate limits expire, ignore spoofed forwarding locally, and fail closed in production', async () => {
  let clock = time;
  const likes = createDesignLikes({ env: {}, now: () => clock });
  for (let i = 0; i < 60; i++) assert.equal(await likes.allow(request({})), true);
  assert.equal(await likes.allow(request({}, '', { 'x-forwarded-for': '203.0.113.2' })), false);
  clock += 60000;
  assert.equal(await likes.allow(request({})), true);
  const unavailable = createLikesHandler({ env: { VERCEL: '1' } });
  const res = response(); await unavailable(request(), res); assert.equal(res.code, 503);
  const limited = createLikesHandler({ env: {}, likes: { identity: () => null, allow: async () => false } });
  const limitRes = response(); await limited(request({ action: 'identify' }), limitRes);
  assert.equal(limitRes.code, 429);
  assert.equal(limitRes.headers['Retry-After'], '60');
  assert.equal(limitRes.headers['Set-Cookie'], undefined);
});

test('Supabase writes are idempotent and use hashed IP rate counters', async () => {
  const queries = [];
  const db = createMockDb((query, values) => {
    queries.push({ query, values });
    if (query.startsWith('insert into schedsnap_app.rate_limits')) return [{ count: 1 }];
    if (query.startsWith('insert into schedsnap_app.design_likes')) return [];
    if (query.startsWith('select count(*)::int as count')) return [{ count: 3 }];
    if (query.includes('group by design_id')) return [{ design_id: 'design', count: 3 }];
    if (query.includes('where visitor_id =')) return [{ design_id: 'design' }];
    throw new Error(`Unexpected query: ${query}`);
  });
  const likes = createDesignLikes({ env, now: () => time, db });
  assert.equal(await likes.allow(request({}, '', { 'x-vercel-forwarded-for': '203.0.113.1' })), true);
  assert.deepEqual(await likes.write('design', 'browser', true), { count: 3, liked: true });
  assert.deepEqual(await likes.read(['design'], 'browser'), { design: { count: 3, liked: true } });
  assert.match(queries[0].query, /schedsnap_app\.rate_limits/);
  assert.ok(!JSON.stringify(queries[0]).includes('203.0.113.1'));
  assert.match(queries[1].query, /on conflict \(design_id, visitor_id\) do nothing/i);
  assert.match(queries[2].query, /count\(\*\)::int as count/i);
});

test('Supabase failures and malformed counts never report success', async () => {
  await assert.rejects(createDesignLikes({ env, db: createMockDb(async () => { throw new Error('db down'); }) }).write('design', 'browser', true));
  await assert.rejects(createDesignLikes({ env, db: createMockDb(async () => [{ count: -1 }]) }).write('design', 'browser', true));
  await assert.rejects(createDesignLikes({ env, db: createMockDb(async () => null) }).read(['design'], null));
});

test('180 designs need one shared counts read plus one browser-index read after warmup', async () => {
  let clock = time;
  const ids = Array.from({ length: 180 }, (_, i) => `design-${i}`);
  const queries = [];
  const db = createMockDb((query, values) => {
    queries.push({ query, values });
    if (query.includes('group by design_id')) return ids.map(id => ({ design_id: id, count: 2 }));
    if (query.includes('where visitor_id =')) return [{ design_id: ids[0] }];
    throw new Error(`Unexpected query: ${query}`);
  });
  const likes = createDesignLikes({ env, now: () => clock, db });
  const guests = await Promise.all(Array.from({ length: 10 }, () => likes.read(ids, null)));
  assert.equal(queries.length, 1);
  assert.equal(guests[0][ids[0]].count, 2);
  const mine = await likes.read(ids, 'v2:browser');
  assert.equal(queries.length, 2);
  assert.equal(mine[ids[0]].liked, true);
  assert.equal(mine[ids[1]].liked, false);
  await likes.read(ids, null);
  assert.equal(queries.length, 2);
  clock += 60000;
  await likes.read(ids, null);
  assert.equal(queries.length, 3);
});

test('confirmed writes update cached public counts without another counts read', async () => {
  const queries = [];
  const db = createMockDb((query) => {
    queries.push(query);
    if (query.includes('group by design_id')) return [{ design_id: 'design', count: 4 }];
    if (query.startsWith('insert into schedsnap_app.design_likes')) return [];
    if (query.startsWith('select count(*)::int as count')) return [{ count: 5 }];
    throw new Error(`Unexpected query: ${query}`);
  });
  const likes = createDesignLikes({ env, now: () => time, db });
  await likes.read(['design'], null);
  await likes.write('design', 'v2:browser', true);
  assert.deepEqual((await likes.read(['design'], null)).design, { count: 5, liked: false });
  assert.equal(queries.length, 3);
});
