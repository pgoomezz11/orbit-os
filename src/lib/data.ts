import "server-only";
import { cache } from "react";
import { sql } from "./db";
import type { Config, Profile } from "./types";
import { CriteriaSchema, type Criteria } from "./segments/definitions";
import { evaluate } from "./segments/engine";

export const getConfig = cache(async (): Promise<Config> => (await sql<Config>("select * from v_crm_config"))[0]);
export const getProfiles = cache(async (): Promise<Profile[]> =>
  sql<Profile>("select * from v_contact_profile order by total_spend desc, display_name"));
export const getSuppressed = cache(async (scope = "reactivation"): Promise<Set<string>> => {
  const cfg = await getConfig();
  const rows = await sql<{ contact_id: string }>(
    "select contact_id from suppression where (scope = $1 or scope = 'all_marketing') and (expires_at is null or expires_at > $2)", [scope, cfg.reference_date]);
  return new Set(rows.map((r) => r.contact_id));
});

export interface SegmentRow {
  segment_id: string; slug: string | null; name: string; description: string;
  criteria_json: Criteria; channel: "email" | "sms"; is_system: boolean; updated_at: string;
}
export const getSegments = cache(async () =>
  sql<SegmentRow>("select segment_id, slug, name, description, criteria_json, channel, is_system, updated_at::text from segment order by is_system desc, case when is_system then name end, created_at desc limit 200"));

export async function getSegment(idOrSlug: string): Promise<SegmentRow | null> {
  const isUuid = /^[0-9a-f-]{36}$/i.test(idOrSlug);
  const rows = await sql<SegmentRow>(
    `select segment_id, slug, name, description, criteria_json, channel, is_system, updated_at::text from segment where ${isUuid ? "segment_id = $1" : "slug = $1"}`, [idOrSlug]);
  return rows[0] ?? null;
}

export async function evaluateCriteria(raw: unknown) {
  const criteria = CriteriaSchema.parse(raw);
  const [profiles, cfg, suppressed] = await Promise.all([getProfiles(), getConfig(), getSuppressed()]);
  return { criteria, result: evaluate(profiles, criteria, cfg.reference_date, suppressed), cfg };
}

export async function resolveContactId(id: string): Promise<{ id: string; mergedFrom?: string } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const rows = await sql<{ contact_id: string; merged_into_contact_id: string | null }>(
    "select contact_id, merged_into_contact_id from contact where contact_id = $1", [id]);
  if (!rows.length) return null;
  let cur = rows[0];
  const from = cur.merged_into_contact_id ? id : undefined;
  for (let i = 0; i < 10 && cur.merged_into_contact_id; i++) {
    cur = (await sql<typeof cur>("select contact_id, merged_into_contact_id from contact where contact_id = $1", [cur.merged_into_contact_id]))[0];
  }
  return { id: cur.contact_id, mergedFrom: from };
}

export interface InteractionRow {
  interaction_id: number; source_name: string; source_row_id: string; interaction_type: string; occurred_at: string;
  division: string; product_name: string | null; amount_eur: number | null; status: string; is_purchase: boolean; is_meaningful: boolean;
}
export interface LinkRow {
  link_id: number; source_name: string; source_row_id: string; match_pass: number; match_method: string; match_score: number;
  confidence: string; resolution_status: string; evidence: Record<string, unknown>; raw: Record<string, string>;
}

export async function getContactDetail(id: string) {
  const profile = (await sql<Profile>("select * from v_contact_profile where contact_id = $1", [id]))[0];
  if (!profile) return null;
  const [interactions, links, consents, aliases, reviews, identifiers] = await Promise.all([
    sql<InteractionRow>("select * from interaction where contact_id = $1 order by occurred_at desc, interaction_id desc", [id]),
    sql<LinkRow>(`select l.*, coalesce(to_jsonb(a) - 'ingested_at', to_jsonb(c) - 'ingested_at', to_jsonb(t) - 'ingested_at') as raw
      from contact_source_link l
      left join source_academy a on l.source_name='academy' and a.academy_record_id = l.source_row_id
      left join source_connect c on l.source_name='connect' and c.event_registration_id = l.source_row_id
      left join source_tools t on l.source_name='tools' and t.billing_record_id = l.source_row_id
      where l.contact_id = $1 order by l.match_pass, l.source_name, l.source_row_id`, [id]),
    sql<{ channel: string; consent_status: string; consent_date: string | null; consent_source: string; source_row_id: string }>(
      "select channel, consent_status, consent_date, consent_source, source_row_id from consent where contact_id = $1 order by consent_date desc nulls last", [id]),
    sql<{ merged_contact_id: string; reason: string; merged_at: string; evidence: Record<string, unknown> }>(
      "select merged_contact_id, reason, merged_at::text, evidence from merge_audit where surviving_contact_id = $1", [id]),
    sql<{ review_id: number; reason: string; contact_id: string | null; candidate_contact_id: string | null; other_name: string | null }>(
      `select r.review_id, r.reason, r.contact_id, r.candidate_contact_id,
         (select display_name from contact o where o.contact_id = case when r.contact_id = $1 then r.candidate_contact_id else r.contact_id end) other_name
       from identity_review r where r.contact_id = $1 or r.candidate_contact_id = $1`, [id]),
    sql<{ kind: string; value: string; first_seen_source: string }>("select kind, value, first_seen_source from contact_identifier where contact_id = $1 order by kind, value", [id]),
  ]);
  return { profile, interactions, links, consents, aliases, reviews, identifiers };
}

export const getAffinity = cache(async () =>
  sql<{ bought: string; also_bought: string; base_customers: number; both_customers: number }>("select * from v_division_affinity order by bought, also_bought"));

export async function getMonthly(fromDate: string | null) {
  return sql<{ month: string; academy: number; connect: number; tools: number; new_contacts: number }>(`
    with m as (
      select to_char(date_trunc('month', occurred_at), 'YYYY-MM') as month, division, sum(amount_eur) s
      from interaction where is_purchase and ($1::date is null or occurred_at >= $1::date) group by 1, 2
    ), f as (
      select to_char(date_trunc('month', first_seen_at), 'YYYY-MM') as month, count(*) n
      from v_contact_profile where first_seen_at is not null and ($1::date is null or first_seen_at >= $1::date) group by 1
    ), months as (select month from m union select month from f)
    select months.month,
      coalesce((select s from m where m.month = months.month and division='academy'),0)::float academy,
      coalesce((select s from m where m.month = months.month and division='connect'),0)::float connect,
      coalesce((select s from m where m.month = months.month and division='tools'),0)::float tools,
      coalesce((select n from f where f.month = months.month),0)::int new_contacts
    from months order by month`, [fromDate]);
}

export async function getRecentActivity(limit = 8) {
  return sql<{ contact_id: string; display_name: string | null; interaction_type: string; occurred_at: string; product_name: string | null; amount_eur: number | null; division: string }>(`
    select i.contact_id, c.display_name, i.interaction_type, i.occurred_at, i.product_name, i.amount_eur, i.division
    from interaction i join contact c using (contact_id) where i.is_meaningful
    order by i.occurred_at desc, i.interaction_id desc limit $1`, [limit]);
}

export async function getIdentityOverview() {
  const [byMethod, bySource, reviews, merges, dq, srcQuality, issues, confidence] = await Promise.all([
    sql<{ match_pass: number; match_method: string; resolution_status: string; n: number }>(
      "select match_pass, match_method, resolution_status, count(*)::int n from contact_source_link group by 1,2,3 order by 1,2"),
    sql<{ source_name: string; total: number; linked: number }>(`
      select s.source_name, s.total, (select count(*)::int from contact_source_link l where l.source_name = s.source_name) linked from (
        select 'academy' source_name, count(*)::int total from source_academy union all
        select 'connect', count(*)::int from source_connect union all
        select 'tools', count(*)::int from source_tools) s`),
    sql<{ review_id: number; reason: string; source_name: string; source_row_id: string; contact_id: string | null; candidate_contact_id: string | null;
      evidence: Record<string, unknown>; review_status: string; contact_name: string | null; candidate_name: string | null }>(`
      select r.*, c.display_name contact_name, k.display_name candidate_name
      from identity_review r left join contact c on c.contact_id = r.contact_id left join contact k on k.contact_id = r.candidate_contact_id
      order by case r.reason when 'shared_phone_different_names' then 0 when 'same_name_city' then 1 else 2 end, r.review_id`),
    sql<{ merge_id: number; surviving_contact_id: string; merged_contact_id: string; reason: string; evidence: Record<string, unknown>; survivor_name: string | null }>(`
      select m.*, c.display_name survivor_name from merge_audit m join contact c on c.contact_id = m.surviving_contact_id order by m.merge_id`),
    sql<{ metric_no: number; metric_key: string; label: string; numerator: number; denominator: number; denominator_label: string }>("select * from v_data_quality order by metric_no"),
    sql<{ source_name: string; total_rows: number; missing_values: number; invalid_values: number; ambiguous_values: number; linked_rows: number; duplicate_rows: number }>("select * from v_source_quality order by source_name"),
    sql<{ source_name: string; field: string; issue: string; n: number }>("select source_name, field, issue, count(*)::int n from data_issue group by 1,2,3 order by 1, 4 desc"),
    sql<{ confidence: string; n: number }>("select confidence, count(*)::int n from contact_source_link group by 1"),
  ]);
  return { byMethod, bySource, reviews, merges, dq, srcQuality, issues, confidence };
}

/** A real contact unified from all three sources, preferring one that went through a pass-3 merge. */
export async function getUnificationExample() {
  const rows = await sql<{ contact_id: string }>(`
    select l.contact_id from contact_source_link l join contact c using (contact_id)
    where c.contact_status = 'active' group by l.contact_id
    having count(distinct l.source_name) = 3
    order by count(*) asc, bool_or(l.match_method = 'phone_conflict') desc, l.contact_id limit 1`);
  return rows[0]?.contact_id ?? null;
}
