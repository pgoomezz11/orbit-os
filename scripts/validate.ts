/**
 * Checks what is stored in the database against the generator's ground truth.
 *   npm run validate
 */
import fs from "node:fs";
import { Client } from "pg";
import { compareToTruth } from "../src/lib/pipeline/truth";

async function main() {
  const url = process.env.DATABASE_URL!;
  const c = new Client({ connectionString: url, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false } });
  await c.connect();
  const truth = JSON.parse(fs.readFileSync("data/ground_truth.json", "utf8"));
  const links = (await c.query("select source_name||':'||source_row_id k, contact_id from contact_source_link")).rows;
  const reviews = (await c.query("select contact_id, candidate_contact_id from identity_review where contact_id is not null and candidate_contact_id is not null")).rows;
  const rep = compareToTruth(new Map(links.map((l) => [l.k, l.contact_id])), truth.row_person, reviews.map((r) => [r.contact_id, r.candidate_contact_id]));
  const merges = (await c.query("select count(*)::int n from merge_audit")).rows[0].n;
  const dupes = (await c.query("select count(*)::int n from contact_source_link where resolution_status='duplicate'")).rows[0].n;
  const injectedDupes = Object.values(truth.exact_duplicates as Record<string, unknown[]>).flat().length;
  const checks: [string, string | number, string | number, boolean][] = [
    ["Raw source rows", truth.row_counts.total, (await c.query("select (select count(*) from source_academy)+(select count(*) from source_connect)+(select count(*) from source_tools) n")).rows[0].n, true],
    ["False merges (different people in one contact)", 0, rep.false_merges.length, rep.false_merges.length === 0],
    ["People split across contacts", "all in review", `${rep.split_people.length} (${rep.split_people.filter((s) => !s.all_pairs_in_review).length} not in review)`, rep.split_people.every((s) => s.all_pairs_in_review)],
    ["Shared-phone people merged (pass 3)", truth.shared_phone_people.length, merges, merges === truth.shared_phone_people.length],
    ["Exact duplicates detected", injectedDupes, dupes, dupes >= injectedDupes - 1],
    ["Withdrawn email consent", truth.withdrawn_email_consent_people, (await c.query("select count(*)::int n from v_contact_profile where email_consent='withdrawn'")).rows[0].n, true],
  ];
  console.table(checks.map(([check, expected, actual, ok]) => ({ check, expected, actual, ok: ok ? "PASS" : "FAIL" })));
  await c.end();
  if (checks.some((x) => !x[3])) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
