/**
 * Database side of the pipeline: load raw CSVs into the source tables,
 * run identity resolution over rows not yet linked, and write every
 * decision in ONE transaction. Running it again changes nothing.
 */
import { parseCsv } from "./csv";
import { displayName, displayQuality } from "./normalize";
import { prepare, SOURCE_ID_COL, type Prepared, type SourceName } from "./prepare";
import { resolve, type ExistingState, type ResolutionStats } from "./resolve";
import { PRODUCTS } from "../catalog";
import { SECOND_PURCHASE_JOURNEY, SYSTEM_SEGMENTS } from "../segments/definitions";

export interface Db { query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> }

const SOURCE_TABLE: Record<SourceName, string> = { academy: "source_academy", connect: "source_connect", tools: "source_tools" };

async function insertMany(db: Db, table: string, cols: string[], rows: unknown[][], suffix = "on conflict do nothing") {
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200);
    const params: unknown[] = [];
    const values = chunk.map((r) => `(${r.map((v) => { params.push(v); return `$${params.length}`; }).join(",")})`).join(",");
    await db.query(`insert into ${table} (${cols.join(",")}) values ${values} ${suffix}`, params);
  }
}

/** Raw CSV rows go in exactly as they arrived. Existing rows are left untouched. */
export async function loadSources(db: Db, csv: Record<SourceName, string>) {
  const counts: Record<string, number> = {};
  for (const source of Object.keys(csv) as SourceName[]) {
    const rows = parseCsv(csv[source]);
    if (!rows.length) continue;
    const cols = Object.keys(rows[0]);
    await insertMany(db, SOURCE_TABLE[source], cols, rows.map((r) => cols.map((c) => r[c])), `on conflict (${SOURCE_ID_COL[source]}) do nothing`);
    counts[source] = rows.length;
  }
  return counts;
}

export async function seedReference(db: Db) {
  await insertMany(db, "product", ["product_id", "division", "name", "category", "price_eur", "billing"],
    PRODUCTS.map((p) => [p.id, p.division, p.name, p.category, p.price, p.billing]),
    "on conflict (product_id) do update set price_eur = excluded.price_eur, name = excluded.name");
  for (const s of SYSTEM_SEGMENTS) {
    await db.query(
      `insert into segment (slug, name, description, criteria_json, channel, is_system) values ($1,$2,$3,$4,$5,true)
       on conflict (slug) do update set name=excluded.name, description=excluded.description, criteria_json=excluded.criteria_json, channel=excluded.channel, updated_at=now()`,
      [s.slug, s.name, s.description, JSON.stringify(s.criteria), s.criteria.channel]);
  }
  const j = SECOND_PURCHASE_JOURNEY;
  await db.query(
    `insert into journey (journey_id, name, objective, segment_slug, definition_json) values ($1,$2,$3,$4,$5)
     on conflict (journey_id) do update set definition_json = excluded.definition_json, objective = excluded.objective`,
    [j.journey_id, j.name, j.objective, j.segment_slug, JSON.stringify(j.definition)]);
}

function bestDisplay(variants: string[]): string | null {
  const valid = variants.filter((v) => displayName(v));
  if (!valid.length) return null;
  const best = [...valid].sort((a, b) => displayQuality(b) - displayQuality(a))[0];
  return displayName(best);
}
function mostCommon(values: string[]): string | null {
  if (!values.length) return null;
  const counts = new Map<string, number>();
  values.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1));
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
}

export async function runResolution(db: Db): Promise<ResolutionStats & { written: Record<string, number> }> {
  // ---- read everything the database already knows ----------------------------
  const prepared: Prepared[] = [];
  for (const source of ["academy", "connect", "tools"] as SourceName[]) {
    const { rows } = await db.query(`select * from ${SOURCE_TABLE[source]}`);
    for (const r of rows) {
      const raw = Object.fromEntries(Object.entries(r).filter(([k]) => k !== "ingested_at").map(([k, v]) => [k, v == null ? "" : String(v)]));
      prepared.push(prepare(source, raw));
    }
  }
  const links = await db.query(`select source_name, source_row_id, contact_id from contact_source_link`);
  const contacts = await db.query(
    `select c.contact_id, c.name_key, c.city_key, c.display_name, c.city,
            (select l.source_name || ':' || l.source_row_id from contact_source_link l
              where l.contact_id = c.contact_id and l.match_method = 'new_contact' order by l.link_id limit 1) as seed_key
     from contact c where c.contact_status = 'active'
     order by (select min(l.link_id) from contact_source_link l where l.contact_id = c.contact_id), c.contact_id`);
  const idents = await db.query(
    `select i.contact_id, i.kind, i.value from contact_identifier i join contact c on c.contact_id = i.contact_id where c.contact_status = 'active'`);
  const existing: ExistingState = {
    links: new Map(links.rows.map((l) => [`${l.source_name}:${l.source_row_id}`, String(l.contact_id)])),
    contacts: contacts.rows as unknown as ExistingState["contacts"],
    identifiers: idents.rows as unknown as ExistingState["identifiers"],
  };

  const res = resolve(prepared, existing);
  const byKey = new Map(prepared.map((p) => [p.key, p]));
  const written: Record<string, number> = {};

  await db.query("begin");
  try {
    // contacts: insert new ones (all active first), refresh touched ones
    const newContacts = res.contacts.filter((c) => c.isNew);
    await insertMany(db, "contact", ["contact_id", "display_name", "email_norm", "phone_norm", "city", "name_key", "city_key"],
      newContacts.map((c) => [c.id, bestDisplay(c.nameVariants), c.emails[0] ?? null, c.phones[0] ?? null, mostCommon(c.cityVariants), c.nameKey, c.cityKey]));
    written.contacts = newContacts.length;
    for (const c of res.contacts.filter((x) => !x.isNew && x.touched && x.status === "active")) {
      await db.query(
        `update contact set display_name = coalesce($2, display_name), email_norm = coalesce(email_norm, $3), phone_norm = coalesce(phone_norm, $4),
           city = coalesce(city, $5), updated_at = now() where contact_id = $1`,
        [c.id, bestDisplay(c.nameVariants), c.emails[0] ?? null, c.phones[0] ?? null, mostCommon(c.cityVariants)]);
    }

    await insertMany(db, "contact_identifier", ["contact_id", "kind", "value", "first_seen_source"],
      res.identifiers.map((i) => [i.contactId, i.kind, i.value, i.source]));
    written.identifiers = res.identifiers.length;

    // merges: the losing ID stays, pointing at the survivor; everything it owned moves
    for (const m of res.merges) {
      await db.query(`update contact set contact_status = 'merged', merged_into_contact_id = $2, updated_at = now() where contact_id = $1`, [m.mergedId, m.survivorId]);
      await db.query(`delete from contact_identifier l where l.contact_id = $1 and exists
        (select 1 from contact_identifier s where s.contact_id = $2 and s.kind = l.kind and s.value = l.value)`, [m.mergedId, m.survivorId]);
      for (const t of ["contact_identifier", "contact_source_link", "interaction", "consent", "suppression"]) {
        await db.query(`update ${t} set contact_id = $2 where contact_id = $1`, [m.mergedId, m.survivorId]);
      }
      await db.query(`update contact set merged_into_contact_id = $2 where merged_into_contact_id = $1`, [m.mergedId, m.survivorId]);
      await db.query(`insert into merge_audit (surviving_contact_id, merged_contact_id, match_pass, reason, evidence) values ($1,$2,$3,$4,$5)
        on conflict (merged_contact_id) do nothing`, [m.survivorId, m.mergedId, m.pass, m.reason, JSON.stringify(m.evidence)]);
    }
    written.merges = res.merges.length;

    await insertMany(db, "contact_source_link",
      ["contact_id", "source_name", "source_row_id", "match_pass", "match_method", "match_score", "confidence", "resolution_status", "evidence"],
      res.links.map((l) => [l.contactId, l.source, l.rowId, l.pass, l.method, l.score, l.confidence, l.status, JSON.stringify(l.evidence)]),
      "on conflict (source_name, source_row_id) do nothing");
    written.links = res.links.length;

    await insertMany(db, "identity_review", ["reason", "source_name", "source_row_id", "contact_id", "candidate_contact_id", "evidence"],
      res.reviews.map((r) => [r.reason, r.source, r.rowId, r.contactId, r.candidateId, JSON.stringify(r.evidence)]));
    written.reviews = res.reviews.length;

    // interactions + consent, from the final contact of each newly linked row
    const interactions: unknown[][] = [];
    const consents: unknown[][] = [];
    for (const [key, contactId] of res.rowContact) {
      const p = byKey.get(key)!;
      if (p.interaction) {
        const i = p.interaction;
        interactions.push([contactId, p.source, p.rowId, i.interaction_type, i.occurred_at, i.division, i.product_name, i.amount_eur,
          i.channel, i.status, i.is_purchase, i.is_meaningful, i.subscription_id, i.subscription_status]);
      }
      if (p.consent && p.consent.status !== "unknown") {
        consents.push([contactId, p.consent.channel, p.consent.status, p.consent.date, p.consent.status === "withdrawn" ? p.consent.date : null, p.source, p.rowId]);
      }
    }
    await insertMany(db, "interaction", ["contact_id", "source_name", "source_row_id", "interaction_type", "occurred_at", "division", "product_name",
      "amount_eur", "channel", "status", "is_purchase", "is_meaningful", "subscription_id", "subscription_status"], interactions,
      "on conflict (source_name, source_row_id) do nothing");
    written.interactions = interactions.length;
    await insertMany(db, "consent", ["contact_id", "channel", "consent_status", "consent_date", "withdrawn_at", "consent_source", "source_row_id"], consents,
      "on conflict (consent_source, source_row_id, channel) do nothing");
    written.consents = consents.length;

    const issues = prepared.flatMap((p) => p.issues.map((i) => [p.source, p.rowId, i.field, i.issue, i.raw]));
    await insertMany(db, "data_issue", ["source_name", "source_row_id", "field", "issue", "raw_value"], issues,
      "on conflict (source_name, source_row_id, field) do nothing");

    await db.query("commit");
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
  return { ...res.stats, written };
}
