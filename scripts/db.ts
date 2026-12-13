/**
 * Database setup for ORBIT OS. Needs DATABASE_URL (Supabase → Project
 * Settings → Database → Connection string, "Session pooler" URI).
 *
 *   npm run db:setup     schema + reference data + raw CSVs + identity resolution
 *   npm run db:ingest    load any new CSV rows + resolve (safe to repeat)
 */
import fs from "node:fs";
import path from "node:path";
import { Client } from "pg";
import { loadSources, runResolution, seedReference } from "../src/lib/pipeline/ingest";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.");
  process.exit(1);
}
const mode = process.argv[2] ?? "setup";
const csv = {
  academy: fs.readFileSync(path.join("data", "orbit_academy.csv"), "utf8"),
  connect: fs.readFileSync(path.join("data", "orbit_connect.csv"), "utf8"),
  tools: fs.readFileSync(path.join("data", "orbit_tools.csv"), "utf8"),
};

async function main() {
  const local = /localhost|127\.0\.0\.1/.test(url!);
  const client = new Client({ connectionString: url, ssl: local ? false : { rejectUnauthorized: false } });
  await client.connect();
  if (mode === "setup") {
    console.log("→ applying schema");
    await client.query(fs.readFileSync(path.join("supabase", "schema.sql"), "utf8"));
  }
  console.log("→ reference data (products, segments, journey)");
  await seedReference(client);
  console.log("→ raw sources", await loadSources(client, csv));
  console.log("→ identity resolution");
  const stats = await runResolution(client);
  console.table(stats);
  const dq = await client.query("select metric_no, label, numerator, denominator from v_data_quality order by metric_no");
  console.table(dq.rows);
  await client.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
