import { readFileSync } from 'node:fs';
import postgres from 'postgres';

const appPools = new Map();

function buildOptions(url, max) {
  for (const parameter of ['ssl', 'sslmode', 'sslrootcert', 'sslnegotiation']) url.searchParams.delete(parameter);
  const ca = readFileSync(new URL('../supabase/prod-ca-2021.crt', import.meta.url));
  return {
    ssl: { ca, servername: url.hostname, rejectUnauthorized: true },
    prepare: false,
    max,
    idle_timeout: 20,
    connect_timeout: 6,
    connection: { statement_timeout: 5000 },
  };
}

export function connectCreatorDatabase(env) {
  const url = new URL(env.SUPABASE_DB_URL);
  return postgres(url.toString(), buildOptions(url, 2));
}

export function getAppDatabase(env = process.env) {
  const raw = env.SUPABASE_DB_URL;
  if (!raw) throw new Error('Database is not configured');
  let sql = appPools.get(raw);
  if (!sql) {
    const url = new URL(raw);
    sql = postgres(url.toString(), buildOptions(url, 5));
    appPools.set(raw, sql);
  }
  return sql;
}
