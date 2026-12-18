import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { getAppDatabase } from './creatorDatabase.js';

const COOKIE = 'schedsnap_likes';
const YEAR = 31536000;
const COUNTS_CACHE_MS = 60000;

export function createDesignLikes({ env = process.env, db, getDb = () => db || getAppDatabase(env), now = () => Date.now() } = {}) {
  const production = Boolean(env.VERCEL || env.NODE_ENV === 'production');
  const configured = Boolean((db || env.SUPABASE_DB_URL) && env.IMPORT_LIMIT_SECRET);
  const secret = env.IMPORT_LIMIT_SECRET || 'local-development-likes';
  const mac = value => createHmac('sha256', secret).update(`schedsnap-likes:${value}`).digest('base64url');
  const votes = new Map();
  const attempts = new Map();
  let countsCache;
  let countsPending;
  let countsRevision = 0;

  function identity(request) {
    const token = request.headers?.cookie?.split(';').map(s => s.trim()).find(s => s.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
    const match = /^(v2\.)?([a-f0-9]{32})\.(\d{10})\.([\w-]{43})$/.exec(token || '');
    if (!match) return null;
    const [, version = '', id, expiry, signature] = match;
    if (+expiry <= now() / 1000 || +expiry > now() / 1000 + YEAR) return null;
    return timingSafeEqual(Buffer.from(signature), Buffer.from(mac(`${version}${id}.${expiry}`))) ? version ? `v2:${id}` : id : null;
  }

  function cookie() {
    const value = `v2.${randomBytes(16).toString('hex')}.${Math.floor(now() / 1000) + YEAR}`;
    return `${COOKIE}=${value}.${mac(value)}; Path=/api/likes; HttpOnly; SameSite=Strict; Max-Age=${YEAR}${production ? '; Secure' : ''}`;
  }

  function ready() {
    if (production && !configured) throw new Error('Like storage unavailable');
  }

  function result(count, liked) {
    if (!Number.isSafeInteger(count) || count < 0 || ![0, 1].includes(liked)) throw new Error('Invalid like count');
    return { count, liked: liked === 1 };
  }

  async function counts(ids) {
    const catalogKey = ids.join(',');
    if (countsCache?.catalogKey === catalogKey && countsCache.expires > now()) return countsCache.values;
    if (countsPending) { await countsPending; return counts(ids); }
    const revision = countsRevision;
    countsPending = (async () => {
      const sql = getDb();
      const rows = await sql`
        select design_id, count(*)::int as count
        from schedsnap_app.design_likes
        where design_id = any(${ids})
        group by design_id
      `;
      if (!Array.isArray(rows)) throw new Error('Invalid like storage reply');
      const map = new Map();
      for (const row of rows) map.set(row.design_id, result(Number(row.count), 0).count);
      const values = Object.fromEntries(ids.map(id => [id, map.get(id) ?? 0]));
      if (revision === countsRevision) countsCache = { catalogKey, values, expires: now() + COUNTS_CACHE_MS };
      return values;
    })();
    try { return await countsPending; }
    finally { countsPending = null; }
  }

  async function likedDesigns(visitor) {
    if (!visitor) return new Set();
    const sql = getDb();
    const rows = await sql`
      select design_id
      from schedsnap_app.design_likes
      where visitor_id = ${visitor}
    `;
    if (!Array.isArray(rows)) throw new Error('Invalid browser likes');
    return new Set(rows.map(row => row.design_id));
  }

  return {
    identity, cookie,
    async read(ids, visitor) {
      ready();
      if (!configured) return Object.fromEntries(ids.map(id => [id, { count: votes.get(id)?.size || 0, liked: Boolean(visitor && votes.get(id)?.has(visitor)) }]));
      if (!ids.length) return {};
      const [values, mine] = await Promise.all([counts(ids), likedDesigns(visitor)]);
      return Object.fromEntries(ids.map(id => [id, { count: Math.max(values[id], mine.has(id) ? 1 : 0), liked: mine.has(id) }]));
    },
    async allow(request) {
      ready();
      // Vercel replaces this header. Ignore client-supplied forwarded IPs locally.
      const ip = env.VERCEL ? request.headers?.['x-vercel-forwarded-for']?.split(',')[0]?.trim() : request.socket?.remoteAddress;
      if (!ip || !isIP(ip)) throw new Error('Like rate-limit identity unavailable');
      const minute = Math.floor(now() / 60000);
      const identityHash = mac(`${minute}:${ip}`);
      let count;
      if (configured) {
        const sql = getDb();
        const expiresAt = new Date((minute + 2) * 60000);
        const rows = await sql`
          insert into schedsnap_app.rate_limits (scope, bucket, identity, count, expires_at)
          values ('like_rate', ${minute}, ${identityHash}, 1, ${expiresAt})
          on conflict (scope, bucket, identity) do update
          set count = schedsnap_app.rate_limits.count + 1
          returning count
        `;
        if (!Array.isArray(rows) || !rows.length) throw new Error('Invalid like rate limit');
        count = Number(rows[0].count);
      } else {
        const key = `${minute}:${identityHash}`;
        for (const [oldKey, entry] of attempts) if (entry.minute !== minute) attempts.delete(oldKey);
        if (attempts.size >= 10000 && !attempts.has(key)) return false;
        count = (attempts.get(key)?.count || 0) + 1;
        attempts.set(key, { minute, count });
      }
      if (!Number.isSafeInteger(count) || count < 1) throw new Error('Invalid like rate limit');
      return count <= 60;
    },
    async write(id, visitor, liked) {
      ready();
      if (configured) {
        const sql = getDb();
        if (liked) {
          await sql`
            insert into schedsnap_app.design_likes (design_id, visitor_id)
            values (${id}, ${visitor})
            on conflict (design_id, visitor_id) do nothing
          `;
        } else {
          await sql`
            delete from schedsnap_app.design_likes
            where design_id = ${id} and visitor_id = ${visitor}
          `;
        }
        const rows = await sql`
          select count(*)::int as count
          from schedsnap_app.design_likes
          where design_id = ${id}
        `;
        if (!Array.isArray(rows) || !rows.length) throw new Error('Invalid like storage reply');
        const saved = result(Number(rows[0].count), liked ? 1 : 0);
        countsRevision++;
        if (countsCache) countsCache.values[id] = saved.count;
        return saved;
      }
      const set = votes.get(id) || new Set();
      if (liked) set.add(visitor); else set.delete(visitor);
      votes.set(id, set);
      return result(set.size, liked ? 1 : 0);
    },
  };
}
