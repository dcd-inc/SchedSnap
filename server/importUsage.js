import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { getAppDatabase } from './creatorDatabase.js';

const DAY = 86400000;
const OFFSET = 8 * 3600000;

export function createImportUsage({ env = process.env, db, getDb = () => db || getAppDatabase(env), now = () => Date.now() } = {}) {
  const limit = Math.max(1, Math.floor(Number(env.IMPORT_DAILY_LIMIT) || 15));
  const memory = new Map();
  function context(request) {
    const time = now();
    const day = Math.floor((time + OFFSET) / DAY);
    const resetsAt = (day + 1) * DAY - OFFSET;
    const production = Boolean(env.VERCEL || env.NODE_ENV === 'production');
    // Vercel overwrites this header; never trust client-supplied forwarded IP headers.
    const ip = env.VERCEL ? request.headers?.['x-vercel-forwarded-for']?.split(',')[0]?.trim() : request.socket?.remoteAddress;
    if (!ip || !isIP(ip)) throw new Error('Usage identity unavailable');
    const configured = Boolean((db || env.SUPABASE_DB_URL) && env.IMPORT_LIMIT_SECRET);
    if (production && !configured) throw new Error('Usage storage unavailable');
    const identity = createHmac('sha256', env.IMPORT_LIMIT_SECRET || 'local-development').update(`${day}:${ip}`).digest('hex');
    return { time, day, resetsAt, configured, identity, key: `${day}:${identity}` };
  }
  async function usage(request, reserve = false) {
    const { time, day, resetsAt, configured, identity, key } = context(request);
    let used;
    let allowed = true;
    if (configured) {
      const sql = getDb();
      if (reserve) {
        const rows = await sql`
          insert into schedsnap_app.rate_limits (scope, bucket, identity, count, expires_at)
          values ('import', ${day}, ${identity}, 1, ${new Date(resetsAt)})
          on conflict (scope, bucket, identity) do update
          set count = schedsnap_app.rate_limits.count + 1
          where schedsnap_app.rate_limits.count < ${limit}
          returning count
        `;
        if (!Array.isArray(rows)) throw new Error('Invalid usage response');
        if (rows.length) {
          used = Number(rows[0].count);
          allowed = true;
        } else {
          used = limit;
          allowed = false;
        }
      } else {
        const rows = await sql`
          select count
          from schedsnap_app.rate_limits
          where scope = 'import' and bucket = ${day} and identity = ${identity}
        `;
        if (!Array.isArray(rows)) throw new Error('Invalid usage response');
        used = rows.length ? Number(rows[0].count) : 0;
      }
    } else {
      for (const [entry, value] of memory) if (value.resetsAt <= time) memory.delete(entry);
      used = memory.get(key)?.used || 0;
      allowed = used < limit;
      if (reserve && allowed) { used++; memory.set(key, { used, resetsAt }); }
    }
    if (!Number.isInteger(used) || used < 0 || used > limit) throw new Error('Invalid usage response');
    return { used, limit, resetsAt, allowed: allowed && (reserve || used < limit) };
  }
  // Returns the reserved attempt when analysis never produced a result.
  usage.release = async function release(request) {
    const { day, resetsAt, configured, identity, key } = context(request);
    let used;
    if (configured) {
      const sql = getDb();
      const rows = await sql`
        update schedsnap_app.rate_limits
        set count = greatest(0, count - 1)
        where scope = 'import' and bucket = ${day} and identity = ${identity}
        returning count
      `;
      if (!Array.isArray(rows)) throw new Error('Invalid usage response');
      used = rows.length ? Number(rows[0].count) : 0;
    } else {
      const entry = memory.get(key);
      used = Math.max(0, (entry?.used || 0) - 1);
      if (entry) memory.set(key, { used, resetsAt });
    }
    if (!Number.isInteger(used) || used < 0 || used > limit) throw new Error('Invalid usage response');
    return { used, limit, resetsAt, allowed: used < limit };
  };
  return usage;
}
