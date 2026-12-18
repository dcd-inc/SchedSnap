import test from 'node:test';
import assert from 'node:assert/strict';
import { createFeedbackStore } from '../server/feedbackStore.js';
import { createFeedbackHandler } from '../api/feedback.js';
import { createAdminHandler } from '../api/admin.js';
import { createSession } from '../server/adminAuth.js';

function createMockFeedbackDb(limit = 10) {
  const entries = new Map();
  const counts = new Map();
  const sql = async (strings, ...values) => {
    const query = strings.join('?').replace(/\s+/g, ' ').trim().toLowerCase();
    if (query.startsWith('select count from schedsnap_app.rate_limits')) {
      const key = `${values[0]}:${values[1]}`;
      return counts.has(key) ? [{ count: counts.get(key) }] : [];
    }
    if (query.startsWith('with reserved as')) {
      const [bucket, identity, max, , id, payload, createdAt] = values;
      const key = `${bucket}:${identity}`;
      const current = counts.get(key) || 0;
      if (current >= Math.min(max, limit)) return [];
      counts.set(key, current + 1);
      entries.set(id, { id, payload: JSON.parse(payload), status: 'open', starred: false, read: false, created_at: createdAt });
      return [{ id }];
    }
    if (query.startsWith('select id, payload, status, starred, read, created_at from schedsnap_app.feedback_entries')) {
      return [...entries.values()].sort((a, b) => b.created_at - a.created_at || b.id.localeCompare(a.id));
    }
    if (query.startsWith('select id from schedsnap_app.feedback_entries where id = any')) {
      return values[0].filter(id => entries.has(id)).map(id => ({ id }));
    }
    if (query.startsWith('update schedsnap_app.feedback_entries set status =') && query.includes('where id = any')) {
      for (const id of values[1]) entries.get(id).status = values[0];
      return values[1].map(id => ({ id }));
    }
    if (query.startsWith('update schedsnap_app.feedback_entries set read =')) {
      for (const id of values[1]) entries.get(id).read = values[0];
      return values[1].map(id => ({ id }));
    }
    if (query.startsWith('update schedsnap_app.feedback_entries set starred =') && query.includes('where id = any')) {
      for (const id of values[1]) entries.get(id).starred = values[0];
      return values[1].map(id => ({ id }));
    }
    if (query.startsWith('update schedsnap_app.feedback_entries set status =')) {
      const entry = entries.get(values[1]);
      if (!entry) return [];
      entry.status = values[0];
      return [{ id: values[1] }];
    }
    if (query.startsWith('update schedsnap_app.feedback_entries set starred =')) {
      const entry = entries.get(values[1]);
      if (!entry) return [];
      entry.starred = values[0];
      return [{ id: values[1] }];
    }
    if (query.startsWith('delete from schedsnap_app.feedback_entries where id = any')) {
      for (const id of values[0]) entries.delete(id);
      return values[0].map(id => ({ id }));
    }
    throw new Error(`Unexpected query: ${query}`);
  };
  sql.begin = async fn => fn(sql);
  return { sql, entries, counts };
}

test('ten feedback submissions per IP reach the protected admin inbox and reset at Manila midnight', async () => {
  let time = Date.UTC(2026, 9, 28, 15, 59, 59);
  const env = { IMPORT_LIMIT_SECRET: 'feedback-integration-test', ADMIN_PASSWORD: 'feedback-test-password-long-enough' };
  const store = createFeedbackStore({ env, now: () => time });
  const handler = createFeedbackHandler({ store });
  const admin = createAdminHandler({ env, feedback: createFeedbackStore({ env }) });
  const request = { method: 'POST', socket: { remoteAddress: '192.0.2.89' }, headers: { host: 'example.com', origin: 'https://example.com', 'content-type': 'application/json' }, body: { category: 'Feature request', message: 'Feedback integration test' } };
  const response = () => ({ setHeader() {}, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });
  let allowance = response(); await handler({ ...request, method: 'GET' }, allowance);
  assert.equal(allowance.code, 200); assert.equal(allowance.body.remaining, 10);
  for (let index = 0; index < 10; index++) {
    const result = response(); await handler(request, result); assert.equal(result.code, 201);
  }
  let result = response(); await handler(request, result); assert.equal(result.code, 429);
  allowance = response(); await handler({ ...request, method: 'GET' }, allowance);
  assert.equal(allowance.body.remaining, 0); assert.equal(allowance.body.limit, 10);
  // Client-supplied forwarding headers cannot bypass the local IP limit.
  result = response(); await handler({ ...request, headers: { ...request.headers, 'x-forwarded-for': '192.0.2.90' } }, result); assert.equal(result.code, 429);
  result = response(); await handler({ ...request, socket: { remoteAddress: '192.0.2.90' } }, result); assert.equal(result.code, 201);
  const inbox = { method: 'GET', url: '/api/admin?action=feedback', headers: {} };
  result = response(); await admin(inbox, result); assert.equal(result.code, 401);
  result = response(); await admin({ ...inbox, headers: { cookie: `schedsnap_admin=${createSession(env)}` } }, result);
  assert.equal(result.code, 200);
  const accepted = result.body.feedback.filter(item => item.message === request.body.message);
  assert.equal(accepted.length, 11);
  assert.ok(accepted.every(item => item.id && !item.resolved));
  time += 1000;
  allowance = response(); await handler({ ...request, method: 'GET' }, allowance);
  assert.equal(allowance.body.remaining, 10);
  result = response(); await handler(request, result); assert.equal(result.code, 201);
});

test('feedback limit resets daily and only accepted submissions are stored', async () => {
  let now = Date.UTC(2026, 0, 1);
  const store = createFeedbackStore({ env: { FEEDBACK_DAILY_LIMIT: '2' }, now: () => now });
  const request = { socket: { remoteAddress: '192.0.2.42' } };
  const message = { category: 'Feature request', message: 'Add a design' };
  assert.equal(await store.submit(request, message), true);
  assert.equal(await store.submit(request, message), true);
  assert.equal(await store.submit(request, message), false);
  assert.equal((await store.read()).filter(item => item.message === message.message).length, 2);
  now += 86400000;
  assert.equal(await store.submit(request, message), true);
});

test('feedback handler validates input and reports storage failures', async () => {
  const handler = createFeedbackHandler({ store: { submit: async () => { throw Error(); } } });
  const request = { method: 'POST', headers: { host: 'example.com', origin: 'https://example.com', 'content-type': 'application/json' }, body: { category: 'Feature request', message: 'x'.repeat(501) } };
  const response = { setHeader() {}, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await handler(request, response); assert.equal(response.code, 400);
  request.body.message = 'A suggestion';
  await handler(request, response); assert.equal(response.code, 503);
});

test('Supabase feedback persists submissions, status updates, bulk edits, and deletes atomically', async () => {
  const { sql, entries } = createMockFeedbackDb(10);
  const env = { SUPABASE_DB_URL: 'postgres://example', IMPORT_LIMIT_SECRET: 'secret' };
  const store = createFeedbackStore({ env, db: sql });
  assert.equal(await store.submit({ socket: { remoteAddress: '192.0.2.55' } }, { category: 'Feature request', message: 'A suggestion' }), true);
  const [item] = await store.read();
  assert.equal(item.message, 'A suggestion');
  assert.equal(await store.setResolved(item.id, true), true);
  assert.equal((await store.read())[0].resolved, true);
  assert.equal(await store.updateMany([item.id], { starred: true }), true);
  assert.equal(await store.updateMany([item.id], { read: true }), true);
  assert.equal(await store.updateMany([item.id], { status: 'trash' }), true);
  const persisted = createFeedbackStore({ env, db: sql });
  let [updated] = await persisted.read();
  assert.equal(updated.starred, true);
  assert.equal(updated.read, true);
  assert.equal(updated.status, 'open');
  assert.equal(await persisted.updateMany([item.id], { status: 'open' }), true);
  [updated] = await persisted.read();
  assert.equal(updated.starred, true);
  assert.equal(updated.read, true);
  assert.equal(updated.status, 'open');
  assert.equal(await persisted.updateMany([item.id, 'missing'], { status: 'archived' }), false);
  assert.equal((await persisted.read())[0].status, 'open');
  assert.equal(await persisted.setStatus('missing', 'trash'), false);
  await assert.rejects(persisted.setStatus(item.id, 'invalid'), /Invalid feedback status/);
  assert.equal(await persisted.setResolved('missing', true), false);
  assert.equal(await persisted.deleteMany([item.id]), true);
  assert.equal(entries.size, 0);
  assert.deepEqual(await persisted.read(), []);
});

test('permanent local deletion removes message metadata without resetting the daily allowance', async () => {
  const store = createFeedbackStore({ env: { IMPORT_LIMIT_SECRET: 'delete-feedback-test', FEEDBACK_DAILY_LIMIT: '1' } });
  const request = { socket: { remoteAddress: '192.0.2.169' } };
  await store.submit(request, { category: 'Feature request', message: 'Delete this test message' });
  const item = (await store.read()).find(entry => entry.message === 'Delete this test message');
  await store.updateMany([item.id], { starred: true });
  assert.equal(await store.deleteMany([item.id]), true);
  assert.equal((await store.read()).some(entry => entry.id === item.id), false);
  assert.equal((await store.status(request)).remaining, 0);
});
