import { createHmac, randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { getAppDatabase } from './creatorDatabase.js';

const local = { counts: new Map(), messages: [], statuses: new Map() };
const VALID_STATUSES = ['open', 'resolved', 'archived', 'trash'];

export function createFeedbackStore({ env = process.env, db, getDb = () => db || getAppDatabase(env), now = () => Date.now() } = {}) {
  const configured = Boolean((db || env.SUPABASE_DB_URL) && env.IMPORT_LIMIT_SECRET);
  const configuredLimit = Number(env.FEEDBACK_DAILY_LIMIT);
  const limit = Number.isSafeInteger(configuredLimit) && configuredLimit > 0 ? configuredLimit : 10;

  function ready() { if (!configured && (env.VERCEL || env.NODE_ENV === 'production')) throw new Error('Storage unavailable'); }
  function allowanceKey(request) {
    ready();
    const ip = env.VERCEL ? request.headers?.['x-vercel-forwarded-for']?.split(',')[0]?.trim() : request.socket?.remoteAddress;
    if (!ip || !isIP(ip)) throw new Error('Identity unavailable');
    const time = now(), day = Math.floor((time + 28800000) / 86400000), reset = (day + 1) * 86400000 - 28800000;
    const identity = createHmac('sha256', env.IMPORT_LIMIT_SECRET || 'local-development').update(`feedback:${day}:${ip}`).digest('hex');
    const key = `feedback:${day}:${identity}`;
    return { day, identity, key, reset, time };
  }
  function mapRow(row) {
    const payload = typeof row.payload === 'string' ? JSON.parse(row.payload) : (row.payload || {});
    const storedStatus = row.status || 'open';
    const status = storedStatus === 'trash' ? 'open' : storedStatus;
    const createdAt = payload.createdAt || (row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at));
    return {
      ...payload,
      id: row.id,
      createdAt,
      status,
      resolved: status === 'resolved',
      starred: Boolean(row.starred),
      read: Boolean(row.read),
    };
  }
  return {
    async status(request) {
      const { day, identity, key, reset } = allowanceKey(request);
      let count;
      if (configured) {
        const sql = getDb();
        const rows = await sql`
          select count
          from schedsnap_app.rate_limits
          where scope = 'feedback' and bucket = ${day} and identity = ${identity}
        `;
        if (!Array.isArray(rows)) throw new Error('Invalid feedback count');
        count = rows.length ? Number(rows[0].count) : 0;
      } else {
        count = Number(local.counts.get(key)?.count || 0);
      }
      if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid feedback count');
      return { limit, remaining: Math.max(0, limit - count), reset };
    },
    async submit(request, feedback) {
      const { day, identity, key, reset, time } = allowanceKey(request);
      const id = randomUUID();
      const createdAt = new Date(time).toISOString();
      const entry = { id, ...feedback, createdAt };
      if (configured) {
        const sql = getDb();
        const payload = JSON.stringify(entry);
        const rows = await sql`
          with reserved as (
            insert into schedsnap_app.rate_limits (scope, bucket, identity, count, expires_at)
            values ('feedback', ${day}, ${identity}, 1, ${new Date(reset)})
            on conflict (scope, bucket, identity) do update
            set count = schedsnap_app.rate_limits.count + 1
            where schedsnap_app.rate_limits.count < ${limit}
            returning count
          ), inserted as (
            insert into schedsnap_app.feedback_entries (id, payload, created_at)
            select ${id}, ${payload}::jsonb, ${new Date(time)}
            from reserved
            returning id
          )
          select id from inserted
        `;
        if (!Array.isArray(rows)) throw new Error('Storage unavailable');
        return rows.length === 1;
      }
      for (const [k, value] of local.counts) if (value.reset <= time) local.counts.delete(k);
      const count = local.counts.get(key)?.count || 0;
      if (count >= limit) return false;
      local.counts.set(key, { count: count + 1, reset });
      local.messages.unshift(JSON.stringify(entry));
      return true;
    },
    async read() {
      ready();
      if (configured) {
        const sql = getDb();
        const rows = await sql`
          select id, payload, status, starred, read, created_at
          from schedsnap_app.feedback_entries
          order by created_at desc, id desc
        `;
        if (!Array.isArray(rows)) throw new Error('Invalid feedback storage');
        return rows.map(mapRow);
      }
      const messages = local.messages.map(entry => JSON.parse(entry));
      return messages.map(item => {
        const storedStatus = local.statuses.get(item.id) || 'open';
        const status = storedStatus === 'trash' ? 'open' : storedStatus;
        return { ...item, status, resolved: status === 'resolved', starred: local.statuses.get(`star:${item.id}`) === '1', read: local.statuses.get(`read:${item.id}`) === '1' };
      }).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
    },
    async setResolved(id, resolved) {
      return this.setStatus(id, resolved ? 'resolved' : 'open');
    },
    async setStatus(id, status) {
      if (!VALID_STATUSES.includes(status)) throw new Error('Invalid feedback status');
      ready();
      if (configured) {
        const sql = getDb();
        const rows = await sql`
          update schedsnap_app.feedback_entries
          set status = ${status}, updated_at = now()
          where id = ${id}
          returning id
        `;
        return rows.length === 1;
      }
      const messages = await this.read();
      if (!messages.some(item => item.id === id)) return false;
      local.statuses.set(id, status);
      return true;
    },
    async setStarred(id, starred) {
      ready();
      if (configured) {
        const sql = getDb();
        const rows = await sql`
          update schedsnap_app.feedback_entries
          set starred = ${Boolean(starred)}, updated_at = now()
          where id = ${id}
          returning id
        `;
        return rows.length === 1;
      }
      const messages = await this.read();
      if (!messages.some(item => item.id === id)) return false;
      local.statuses.set(`star:${id}`, starred ? '1' : '0');
      return true;
    },
    async updateMany(ids, changes) {
      if (changes.status !== undefined && !VALID_STATUSES.includes(changes.status)) throw new Error('Invalid feedback status');
      ready();
      const uniqueIds = [...new Set(ids)];
      if (!uniqueIds.length) return true;
      if (configured) {
        const sql = getDb();
        const apply = async tx => {
          const existing = await tx`
            select id from schedsnap_app.feedback_entries where id = any(${uniqueIds})
          `;
          if (existing.length !== uniqueIds.length) return false;
          if (changes.status !== undefined) {
            await tx`
              update schedsnap_app.feedback_entries
              set status = ${changes.status}, updated_at = now()
              where id = any(${uniqueIds})
            `;
          } else if (changes.read !== undefined) {
            await tx`
              update schedsnap_app.feedback_entries
              set read = ${Boolean(changes.read)}, updated_at = now()
              where id = any(${uniqueIds})
            `;
          } else {
            await tx`
              update schedsnap_app.feedback_entries
              set starred = ${Boolean(changes.starred)}, updated_at = now()
              where id = any(${uniqueIds})
            `;
          }
          return true;
        };
        return typeof sql.begin === 'function' ? sql.begin(apply) : apply(sql);
      }
      const messages = await this.read();
      const known = new Set(messages.map(item => item.id));
      if (uniqueIds.some(id => !known.has(id))) return false;
      for (const id of uniqueIds) {
        if (changes.status !== undefined) local.statuses.set(id, changes.status);
        else if (changes.read !== undefined) local.statuses.set(`read:${id}`, changes.read ? '1' : '0');
        else local.statuses.set(`star:${id}`, changes.starred ? '1' : '0');
      }
      return true;
    },
    async deleteMany(ids) {
      ready();
      const uniqueIds = [...new Set(ids)];
      if (!uniqueIds.length) return true;
      if (configured) {
        const sql = getDb();
        const apply = async tx => {
          const existing = await tx`
            select id from schedsnap_app.feedback_entries where id = any(${uniqueIds})
          `;
          if (existing.length !== uniqueIds.length) return false;
          await tx`
            delete from schedsnap_app.feedback_entries where id = any(${uniqueIds})
          `;
          return true;
        };
        return typeof sql.begin === 'function' ? sql.begin(apply) : apply(sql);
      }
      const selected = new Set(uniqueIds);
      const found = local.messages.filter(entry => selected.has(JSON.parse(entry).id));
      if (found.length !== uniqueIds.length) return false;
      local.messages = local.messages.filter(entry => !selected.has(JSON.parse(entry).id));
      for (const id of uniqueIds) for (const field of [id, `star:${id}`, `read:${id}`]) local.statuses.delete(field);
      return true;
    },
  };
}
