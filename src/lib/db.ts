import "server-only";
import { Pool, types } from "pg";

// Return DATE as 'YYYY-MM-DD' strings and numerics as JS numbers.
types.setTypeParser(1082, (v) => v);
types.setTypeParser(1700, (v) => parseFloat(v));
types.setTypeParser(20, (v) => parseInt(v, 10));

const globalForPg = globalThis as unknown as { orbitPool?: Pool };

function makePool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");
  const local = /localhost|127\.0\.0\.1/.test(url);
  return new Pool({ connectionString: url, ssl: local ? false : { rejectUnauthorized: false }, max: 3, idleTimeoutMillis: 10000 });
}

export function pool(): Pool {
  if (!globalForPg.orbitPool) globalForPg.orbitPool = makePool();
  return globalForPg.orbitPool;
}

export async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const res = await pool().query(text, params);
  return res.rows as T[];
}
