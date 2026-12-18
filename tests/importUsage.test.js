import test from 'node:test';
import assert from 'node:assert/strict';
import { createImportUsage } from '../server/importUsage.js';

const request = { socket: { remoteAddress: '203.0.113.1' } };

function createMockDb(handler) {
  return async (strings, ...values) => handler(strings.join('?').replace(/\s+/g, ' ').trim(), values);
}

test('15 imports per IP by default, concurrent requests cannot exceed the limit, GET does not consume', async () => {
  const usage = createImportUsage({ env: {} });
  assert.equal((await usage(request)).used, 0);
  const results = await Promise.all(Array.from({ length: 17 }, () => usage(request, true)));
  assert.equal(results.filter(result => result.allowed).length, 15);
  assert.equal((await usage(request)).used, 15);
  assert.equal((await usage({ socket: { remoteAddress: '203.0.113.2' } })).used, 0);
  assert.equal((await usage({ ...request, headers: { 'x-forwarded-for': '203.0.113.99' } })).used, 15);
});

test('IMPORT_DAILY_LIMIT overrides the daily allowance', async () => {
  const usage = createImportUsage({ env: { IMPORT_DAILY_LIMIT: '3' } });
  const results = await Promise.all(Array.from({ length: 5 }, () => usage(request, true)));
  assert.equal(results.filter(result => result.allowed).length, 3);
  assert.equal((await usage(request)).limit, 3);
});

test('allowance resets at midnight Philippine time', async () => {
  let time = Date.parse('2026-10-12T15:59:59Z');
  const usage = createImportUsage({ env: {}, now: () => time });
  const first = await usage(request, true);
  assert.equal(first.resetsAt, Date.parse('2026-10-12T16:00:00Z'));
  time = first.resetsAt;
  assert.equal((await usage(request)).used, 0);
});

test('release refunds a reserved attempt and never drops below zero', async () => {
  const usage = createImportUsage({ env: {} });
  assert.equal((await usage.release(request)).used, 0);
  await usage(request, true);
  await usage(request, true);
  const released = await usage.release(request);
  assert.equal(released.used, 1);
  assert.equal(released.allowed, true);
  await usage.release(request);
  assert.equal((await usage(request)).used, 0);
});

test('Supabase release runs a guarded decrement without exposing the raw IP', async () => {
  let seen;
  const usage = createImportUsage({
    env: { VERCEL: '1', SUPABASE_DB_URL: 'postgres://example', IMPORT_LIMIT_SECRET: 'hash-secret' },
    db: createMockDb((query, values) => { seen = { query, values }; return [{ count: 4 }]; }),
  });
  const result = await usage.release({ headers: { 'x-vercel-forwarded-for': '203.0.113.1' } });
  assert.equal(result.used, 4);
  assert.match(seen.query, /greatest\(0, count - 1\)/i);
  assert.ok(!JSON.stringify(seen).includes('203.0.113.1'));
});

test('production fails closed without storage or trusted IP', async () => {
  await assert.rejects(createImportUsage({ env: { VERCEL: '1' } })({ headers: { 'x-vercel-forwarded-for': '203.0.113.1' } }), /storage unavailable/);
  await assert.rejects(createImportUsage({ env: { VERCEL: '1' } })(request), /identity unavailable/);
});

test('Supabase reserves atomically with daily expiry and stores a hash rather than raw IP', async () => {
  let seen;
  const usage = createImportUsage({
    env: { VERCEL: '1', SUPABASE_DB_URL: 'postgres://example', IMPORT_LIMIT_SECRET: 'hash-secret' },
    db: createMockDb((query, values) => { seen = { query, values }; return []; }),
  });
  const result = await usage({ headers: { 'x-vercel-forwarded-for': '203.0.113.1' } }, true);
  assert.equal(result.allowed, false);
  assert.match(seen.query, /where schedsnap_app\.rate_limits\.count </i);
  assert.ok(!JSON.stringify(seen).includes('203.0.113.1'));
  assert.equal(seen.values[2].getTime(), result.resetsAt);
});

test('Supabase errors and malformed replies block usage', async () => {
  for (const handler of [
    async () => { throw new Error('failure'); },
    async () => [{ count: 16 }],
    async () => null,
  ]) {
    const usage = createImportUsage({ env: { SUPABASE_DB_URL: 'postgres://example', IMPORT_LIMIT_SECRET: 'secret' }, db: createMockDb(handler) });
    await assert.rejects(usage(request, true));
  }
});
