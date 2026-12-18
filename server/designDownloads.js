import { getAppDatabase } from './creatorDatabase.js';

const DEVICES = ['mobile', 'tablet', 'laptop'];

export function createDesignDownloads({ env = process.env, db, getDb = () => db || getAppDatabase(env) } = {}) {
  const configured = Boolean(db || env.SUPABASE_DB_URL);
  const local = new Map();

  function ready() {
    if (!configured && (env.VERCEL || env.NODE_ENV === 'production')) throw new Error('Download storage unavailable');
  }
  function count(value) {
    const number = Number(value);
    if (!Number.isSafeInteger(number) || number < 0) throw new Error('Invalid download count');
    return number;
  }
  async function summary(ids) {
    ready();
    const fields = new Map();
    if (configured && ids.length) {
      const sql = getDb();
      const rows = await sql`
        select design_id, device, count
        from schedsnap_app.design_downloads
        where design_id = any(${ids})
      `;
      if (!Array.isArray(rows)) throw new Error('Invalid download counts');
      for (const row of rows) {
        const key = row.device ? `${row.design_id}:${row.device}` : row.design_id;
        fields.set(key, count(row.count));
      }
    } else if (!configured) {
      for (const [key, value] of local) fields.set(key, count(value));
    }
    const byDevice = Object.fromEntries(DEVICES.map(device => [device, Object.fromEntries(ids.map(id => [id, fields.get(`${id}:${device}`) ?? 0]))]));
    const unassigned = Object.fromEntries(ids.map(id => [id, fields.get(id) ?? 0]));
    const downloads = Object.fromEntries(ids.map(id => [id, unassigned[id] + byDevice.mobile[id] + byDevice.tablet[id] + byDevice.laptop[id]]));
    return { downloads, byDevice, unassigned };
  }
  return {
    summary,
    async read(ids, device) {
      if (device && !DEVICES.includes(device)) throw new Error('Invalid download device');
      // Cards and details show downloads for the device being viewed; the admin dashboard keeps the totals and device split.
      const { downloads, byDevice } = await summary(ids);
      return device ? byDevice[device] : downloads;
    },
    async record(id, device) {
      ready();
      if (device && !DEVICES.includes(device)) throw new Error('Invalid download device');
      const normalizedDevice = device || '';
      if (configured) {
        const sql = getDb();
        const rows = await sql`
          insert into schedsnap_app.design_downloads (design_id, device, count)
          values (${id}, ${normalizedDevice}, 1)
          on conflict (design_id, device) do update
          set count = schedsnap_app.design_downloads.count + 1,
              updated_at = now()
          returning count
        `;
        if (!Array.isArray(rows) || !rows.length) throw new Error('Invalid download storage reply');
        return count(rows[0].count);
      }
      const field = normalizedDevice ? `${id}:${normalizedDevice}` : id;
      const value = (local.get(field) || 0) + 1;
      local.set(field, value);
      return value;
    },
  };
}
