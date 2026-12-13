/** End-to-end: real Postgres (in-process PGlite), real schema, real CSVs. */
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { loadSources, runResolution, seedReference, type Db } from "@/lib/pipeline/ingest";
import { compareToTruth } from "@/lib/pipeline/truth";

const truth = JSON.parse(fs.readFileSync("data/ground_truth.json", "utf8"));
const csv = {
  academy: fs.readFileSync("data/orbit_academy.csv", "utf8"),
  connect: fs.readFileSync("data/orbit_connect.csv", "utf8"),
  tools: fs.readFileSync("data/orbit_tools.csv", "utf8"),
};
let pg: PGlite;
let db: Db;
const one = async (sql: string) => (await db.query(sql)).rows[0] as Record<string, unknown>;
const totals = () => one(`select (select count(*)::int from contact) contacts, (select count(*)::int from interaction) interactions,
  (select coalesce(sum(amount_eur),0)::text from interaction where is_purchase) revenue, (select count(*)::int from contact_source_link) links,
  (select count(*)::int from consent) consents, (select count(*)::int from identity_review) reviews`);

beforeAll(async () => {
  pg = new PGlite();
  db = pg as unknown as Db;
  await pg.exec(fs.readFileSync("supabase/schema.sql", "utf8"));
  await seedReference(db);
  await loadSources(db, csv);
  await runResolution(db);
});

describe("pipeline against Postgres", () => {
  it("keeps raw sources intact", async () => {
    expect(await one(`select (select count(*)::int from source_academy) a, (select count(*)::int from source_connect) c, (select count(*)::int from source_tools) t`))
      .toEqual({ a: truth.row_counts.academy, c: truth.row_counts.connect, t: truth.row_counts.tools });
  });

  it("reconciles: linked rows = active contacts + consolidated rows; + unresolved = all rows", async () => {
    const r = await one(`select (select count(*)::int from contact where contact_status='active') active,
      (select count(*)::int from contact_source_link where match_method <> 'new_contact') consolidated,
      (select count(*)::int from contact_source_link) linked`);
    expect(Number(r.active) + Number(r.consolidated)).toBe(r.linked);
    const unresolvedNoLink = truth.row_counts.total - Number(r.linked);
    expect(unresolvedNoLink).toBe(5);
  });

  it("matches the ground truth: no false merges, every split person is in the review queue", async () => {
    const links = (await db.query(`select source_name||':'||source_row_id k, contact_id from contact_source_link`)).rows;
    const reviews = (await db.query(`select contact_id, candidate_contact_id from identity_review where contact_id is not null and candidate_contact_id is not null`)).rows;
    const rep = compareToTruth(new Map(links.map((l) => [String(l.k), String(l.contact_id)])), truth.row_person,
      reviews.map((r) => [String(r.contact_id), String(r.candidate_contact_id)]));
    expect(rep.false_merges).toEqual([]);
    expect(rep.split_people.filter((s) => !s.all_pairs_in_review)).toEqual([]);
  });

  it("finds all 12 shared-phone people and all 15 exact duplicates", async () => {
    expect((await one(`select count(*)::int n from merge_audit`)).n).toBe(truth.shared_phone_people.length);
    const dupes = Object.values(truth.exact_duplicates).flat().length;
    // one duplicate's original has no usable identifier, so the duplicate is unresolved too
    expect((await one(`select count(*)::int n from contact_source_link where resolution_status='duplicate'`)).n).toBe(dupes - 1);
  });

  it("merged IDs survive as aliases pointing at the survivor", async () => {
    const r = await one(`select count(*)::int n from merge_audit m join contact c on c.contact_id = m.merged_contact_id
      where c.contact_status='merged' and c.merged_into_contact_id = m.surviving_contact_id`);
    expect(r.n).toBe(12);
    expect((await one(`select count(*)::int n from interaction i join contact c using (contact_id) where c.contact_status='merged'`)).n).toBe(0);
  });

  it("is idempotent: a second run changes no counts and no revenue", async () => {
    const before = await totals();
    await loadSources(db, csv);
    const stats = await runResolution(db);
    expect(stats.pass5_new_contacts).toBe(0);
    expect(await totals()).toEqual(before);
  });

  it("consent: withdrawal beats an earlier grant; unknown is never reachable", async () => {
    expect((await one(`select count(*)::int n from v_contact_profile where email_consent='withdrawn'`)).n).toBe(truth.withdrawn_email_consent_people);
    expect((await one(`select count(*)::int n from v_contact_profile where email_reachable and email_consent <> 'granted'`)).n).toBe(0);
    expect((await one(`select count(*)::int n from v_contact_profile where email_reachable and email_norm is null`)).n).toBe(0);
  });

  it("lifecycle and loyalty are separate and consistent", async () => {
    expect((await one(`select count(*)::int n from v_contact_profile where lifecycle_stage='prospect' and loyalty_tier is not null`)).n).toBe(0);
    expect((await one(`select count(*)::int n from v_contact_profile where lifecycle_stage='lapsed' and loyalty_tier is not null`)).n).toBeGreaterThan(0);
  });

  it("data quality metrics have the right denominators", async () => {
    const dq = (await db.query(`select metric_key, numerator, denominator from v_data_quality`)).rows;
    const active = (await one(`select count(*)::int n from contact where contact_status='active'`)).n;
    for (const m of dq) {
      const expected = ["duplicates_consolidated", "unresolved_rows"].includes(String(m.metric_key)) ? truth.row_counts.total : active;
      expect(m.denominator).toBe(expected);
    }
  });
});
