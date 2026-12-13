-- =====================================================================
-- ORBIT OS — database schema (PostgreSQL / Supabase)
-- Run once on an empty database:  npm run db:setup  (or paste in the
-- Supabase SQL editor). Safe to re-run: every object is dropped first.
-- =====================================================================

drop view if exists v_data_quality, v_source_quality, v_division_affinity,
  v_contact_profile, v_contact_consent, v_crm_config cascade;
drop table if exists data_issue, suppression, journey, segment, merge_audit,
  identity_review, consent, interaction, contact_source_link,
  contact_identifier, contact, source_tools, source_connect, source_academy,
  product, crm_config cascade;

-- ---------------------------------------------------------------------
-- Configuration: one place for the reference date and business thresholds
-- ---------------------------------------------------------------------
create table crm_config (
  key         text primary key,
  value       text not null,
  description text not null
);

insert into crm_config (key, value, description) values
  ('reference_date',   '2026-12-01', 'Fixed "today" used by every recency calculation, so numbers are reproducible'),
  ('at_risk_days',     '90',         'Paying customer with no meaningful interaction for this many days is At risk'),
  ('lapsed_months',    '9',          'Paying customer with no meaningful interaction for this many calendar months is Lapsed'),
  ('stale_months',     '24',         'Contact with no meaningful interaction for this many months counts as stale (quality metric 5)'),
  ('tier_builder',     '250',        'Minimum completed historical spend (EUR) for Builder'),
  ('tier_innovator',   '750',        'Minimum completed historical spend (EUR) for Innovator'),
  ('tier_visionary',   '1500',       'Minimum completed historical spend (EUR) for Visionary'),
  ('loyal_min_purchases', '3',       'Loyal: at least this many completed purchases...'),
  ('loyal_min_span_days', '180',     '...spread over at least this many days, and active within at_risk_days');

-- ---------------------------------------------------------------------
-- Product catalogue (prices are fictional, configurable assumptions)
-- ---------------------------------------------------------------------
create table product (
  product_id  text primary key,
  division    text not null check (division in ('academy','connect','tools')),
  name        text not null unique,
  category    text not null,
  price_eur   numeric(10,2) not null check (price_eur >= 0),
  billing     text not null check (billing in ('one_off','monthly')),
  active      boolean not null default true
);

-- ---------------------------------------------------------------------
-- RAW SOURCES — stored exactly as they arrived (all text). Never updated.
-- ---------------------------------------------------------------------
create table source_academy (
  academy_record_id text primary key,
  full_name text, email text, phone text, city text,
  record_type text, course_name text, course_category text,
  registration_date text, purchase_date text, amount_eur text,
  consent_email text, consent_date text,
  ingested_at timestamptz not null default now()
);

create table source_connect (
  event_registration_id text primary key,
  attendee_name text, mobile text, city text,
  event_name text, event_category text, event_date text,
  attendance_status text, ticket_price_eur text,
  consent_sms text, consent_date text,
  ingested_at timestamptz not null default now()
);

create table source_tools (
  billing_record_id text primary key,
  customer_email text, product_name text, subscription_id text,
  billing_date text, billing_status text, amount_eur text,
  subscription_status text,
  ingested_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- CONTACT — one row per person (customer or prospect).
-- contact_id is minted by ORBIT OS and never changes. Email and phone are
-- matching attributes only. A merged contact stays here, pointing at the
-- survivor, so an old ORBIT ID still resolves.
-- ---------------------------------------------------------------------
create table contact (
  contact_id             uuid primary key default gen_random_uuid(),
  display_name           text,
  email_norm             text,
  phone_norm             text,
  city                   text,
  name_key               text,          -- accent/case-free name, comparison only
  city_key               text,
  contact_status         text not null default 'active'
                         check (contact_status in ('active','merged')),
  merged_into_contact_id uuid references contact(contact_id),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  check ((contact_status = 'merged') = (merged_into_contact_id is not null)),
  check (merged_into_contact_id is null or merged_into_contact_id <> contact_id)
);
create index contact_email_idx  on contact (email_norm);
create index contact_phone_idx  on contact (phone_norm);
create index contact_status_idx on contact (contact_status);
create index contact_namecity_idx on contact (name_key, city_key);

-- Every email / phone known for a person (one person can have several).
-- An email belongs to at most one person; a phone may be shared (families),
-- which is exactly the case identity resolution must not merge blindly.
create table contact_identifier (
  identifier_id   bigserial primary key,
  contact_id      uuid not null references contact(contact_id),
  kind            text not null check (kind in ('email','phone')),
  value           text not null,
  first_seen_source text not null,
  unique (kind, value, contact_id)
);
create unique index contact_identifier_email_uq on contact_identifier (value) where kind = 'email';
create index contact_identifier_contact_idx on contact_identifier (contact_id);

-- ---------------------------------------------------------------------
-- LINK TABLE — one row per source row resolved into a contact, with the
-- rule that decided it. A source row resolves to at most one contact.
-- ---------------------------------------------------------------------
create table contact_source_link (
  link_id           bigserial primary key,
  contact_id        uuid not null references contact(contact_id),
  source_name       text not null check (source_name in ('academy','connect','tools')),
  source_row_id     text not null,
  match_pass        smallint not null check (match_pass between 1 and 5),
  match_method      text not null check (match_method in
                    ('email_exact','phone_exact','phone_conflict','new_contact','exact_duplicate')),
  match_score       numeric(3,2) not null check (match_score between 0 and 1),
  confidence        text not null check (confidence in ('high','medium','low')),
  resolution_status text not null check (resolution_status in
                    ('resolved','merged_flagged','pending_review','duplicate')),
  evidence          jsonb not null default '{}'::jsonb,
  resolved_at       timestamptz not null default now(),
  unique (source_name, source_row_id)
);
create index link_contact_idx on contact_source_link (contact_id);

-- Ambiguous identities: never merged automatically
create table identity_review (
  review_id            bigserial primary key,
  reason               text not null check (reason in
                       ('same_name_city','shared_phone_different_names','phone_matches_multiple_contacts','no_usable_identifier')),
  source_name          text not null,
  source_row_id        text not null,
  contact_id           uuid references contact(contact_id),      -- contact created for this row, if any
  candidate_contact_id uuid references contact(contact_id),      -- the contact it might be
  evidence             jsonb not null default '{}'::jsonb,
  review_status        text not null default 'open' check (review_status in ('open','confirmed_same','confirmed_different')),
  created_at           timestamptz not null default now(),
  unique (source_name, source_row_id, reason, candidate_contact_id)
);
create unique index identity_review_nocand_uq on identity_review (source_name, source_row_id, reason) where candidate_contact_id is null;

-- History of every merge: which ID died, which survived, and why
create table merge_audit (
  merge_id             bigserial primary key,
  surviving_contact_id uuid not null references contact(contact_id),
  merged_contact_id    uuid not null unique references contact(contact_id),
  match_pass           smallint not null,
  reason               text not null,
  evidence             jsonb not null default '{}'::jsonb,
  merged_at            timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- INTERACTION — one row per thing that happened, from any source
-- ---------------------------------------------------------------------
create table interaction (
  interaction_id      bigserial primary key,
  contact_id          uuid not null references contact(contact_id),
  source_name         text not null,
  source_row_id       text not null,
  interaction_type    text not null check (interaction_type in
                      ('course_purchase','course_registration','event_attended','event_no_show',
                       'event_cancelled','subscription_payment','billing_failed','data_error')),
  occurred_at         date not null,
  division            text not null check (division in ('academy','connect','tools')),
  product_name        text,
  amount_eur          numeric(10,2) check (amount_eur is null or amount_eur >= 0),
  channel             text not null check (channel in ('online','event','billing')),
  status              text not null,
  is_purchase         boolean not null,   -- completed paid transaction
  is_meaningful       boolean not null,   -- counts as engagement (see CLAUDE.md)
  subscription_id     text,
  subscription_status text,
  unique (source_name, source_row_id)     -- re-running the import cannot duplicate revenue
);
create index interaction_contact_idx on interaction (contact_id, occurred_at);

-- ---------------------------------------------------------------------
-- CONSENT — every permission statement, by person and channel.
-- The effective state is computed in v_contact_consent.
-- ---------------------------------------------------------------------
create table consent (
  consent_id     bigserial primary key,
  contact_id     uuid not null references contact(contact_id),
  channel        text not null check (channel in ('email','sms')),
  consent_status text not null check (consent_status in ('granted','denied','withdrawn','unknown')),
  consent_date   date,
  withdrawn_at   date,
  consent_source text not null,
  source_row_id  text not null,
  purpose        text not null default 'marketing',
  unique (consent_source, source_row_id, channel)
);
create index consent_contact_idx on consent (contact_id, channel);

create table suppression (
  suppression_id bigserial primary key,
  contact_id     uuid not null references contact(contact_id),
  scope          text not null check (scope in ('reactivation','all_marketing')),
  reason         text not null,
  created_at     date not null,
  expires_at     date
);

-- ---------------------------------------------------------------------
-- SEGMENT & JOURNEY — definitions only, never frozen member lists
-- ---------------------------------------------------------------------
create table segment (
  segment_id    uuid primary key default gen_random_uuid(),
  slug          text unique,
  name          text not null check (length(name) between 2 and 80),
  description   text not null default '' check (length(description) <= 400),
  criteria_json jsonb not null,
  channel       text not null check (channel in ('email','sms')),
  is_system     boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table journey (
  journey_id      text primary key,
  name            text not null,
  objective       text not null,
  segment_slug    text references segment(slug),
  definition_json jsonb not null,
  created_at      timestamptz not null default now()
);

-- Field-level findings written by the normalisation step (data quality evidence)
create table data_issue (
  issue_id      bigserial primary key,
  source_name   text not null,
  source_row_id text not null,
  field         text not null,
  issue         text not null check (issue in ('missing','invalid','ambiguous_format')),
  raw_value     text,
  unique (source_name, source_row_id, field)
);

-- =====================================================================
-- VIEWS — every derived attribute is computed here, never typed by hand
-- =====================================================================

create view v_crm_config as
select
  (max(value) filter (where key='reference_date'))::date        as reference_date,
  (max(value) filter (where key='at_risk_days'))::int           as at_risk_days,
  (max(value) filter (where key='lapsed_months'))::int          as lapsed_months,
  (max(value) filter (where key='stale_months'))::int           as stale_months,
  (max(value) filter (where key='tier_builder'))::numeric       as tier_builder,
  (max(value) filter (where key='tier_innovator'))::numeric     as tier_innovator,
  (max(value) filter (where key='tier_visionary'))::numeric     as tier_visionary,
  (max(value) filter (where key='loyal_min_purchases'))::int    as loyal_min_purchases,
  (max(value) filter (where key='loyal_min_span_days'))::int    as loyal_min_span_days
from crm_config;

-- Effective consent per contact and channel.
-- Rule: the most recent dated statement wins. On the same date, a refusal
-- or withdrawal beats a grant. Undated statements rank below dated ones.
-- No statement at all = 'unknown', which is never treated as granted.
create view v_contact_consent as
select distinct on (contact_id, channel)
  contact_id, channel, consent_status, consent_date, consent_source
from consent
where consent_status <> 'unknown'
order by contact_id, channel,
  consent_date desc nulls last,
  case consent_status when 'withdrawn' then 0 when 'denied' then 1 else 2 end;

create view v_contact_profile as
with cfg as (select * from v_crm_config),
agg as (
  select c.contact_id,
    min(i.occurred_at) filter (where i.is_purchase)              as first_purchase_at,
    max(i.occurred_at) filter (where i.is_purchase)              as last_purchase_at,
    max(i.occurred_at) filter (where i.is_meaningful)            as last_meaningful_at,
    min(i.occurred_at)                                           as first_seen_at,
    count(i.*) filter (where i.is_purchase)::int                 as purchase_count,
    coalesce(sum(i.amount_eur) filter (where i.is_purchase), 0)  as total_spend,
    count(distinct i.division) filter (where i.is_purchase or i.is_meaningful)::int as divisions_used,
    coalesce(bool_or(i.division='academy' and i.is_purchase), false) as bought_academy,
    coalesce(bool_or(i.division='connect' and i.is_purchase), false) as bought_connect,
    coalesce(bool_or(i.division='tools'   and i.is_purchase), false) as bought_tools,
    coalesce(bool_or(i.division='academy' and (i.is_purchase or i.is_meaningful)), false) as used_academy,
    coalesce(bool_or(i.division='connect' and (i.is_purchase or i.is_meaningful)), false) as used_connect,
    coalesce(bool_or(i.division='tools'   and (i.is_purchase or i.is_meaningful)), false) as used_tools
  from contact c
  left join interaction i on i.contact_id = c.contact_id
  where c.contact_status = 'active'
  group by c.contact_id
),
pref as (
  select distinct on (contact_id) contact_id, division as preferred_division
  from (select contact_id, division, sum(amount_eur) s, count(*) n
        from interaction where is_purchase group by contact_id, division) d
  order by contact_id, s desc, n desc, division
),
acq as (
  select distinct on (contact_id) contact_id, source_name as acquisition_source
  from interaction order by contact_id, occurred_at, source_name
),
subs as (
  select contact_id, count(*)::int as active_subscriptions
  from (select distinct on (subscription_id) contact_id, subscription_status
        from interaction where subscription_id is not null and is_purchase
        order by subscription_id, occurred_at desc) last_bill
  where subscription_status = 'active'
  group by contact_id
),
base as (
  select c.contact_id, c.display_name, c.email_norm, c.phone_norm, c.city, c.created_at,
    a.first_purchase_at, a.last_purchase_at, a.last_meaningful_at, a.first_seen_at,
    a.purchase_count, a.total_spend,
    case when a.purchase_count > 0 then round(a.total_spend / a.purchase_count, 2) end as avg_order_value,
    p.preferred_division, a.divisions_used,
    a.bought_academy, a.bought_connect, a.bought_tools,
    a.used_academy, a.used_connect, a.used_tools,
    coalesce(s.active_subscriptions, 0) as active_subscriptions,
    q.acquisition_source,
    (cfg.reference_date - a.last_meaningful_at) as days_since_last_interaction,
    (cfg.reference_date - a.first_seen_at)      as tenure_days,
    coalesce(ce.consent_status, 'unknown')      as email_consent,
    coalesce(cs.consent_status, 'unknown')      as sms_consent,
    (ce.consent_status = 'granted' and c.email_norm is not null) is true as email_reachable,
    (cs.consent_status = 'granted' and c.phone_norm is not null) is true as sms_reachable,
    case
      when a.purchase_count = 0 then 'prospect'
      when a.last_meaningful_at is null
        or a.last_meaningful_at <= (cfg.reference_date - make_interval(months => cfg.lapsed_months))::date then 'lapsed'
      when a.last_meaningful_at <= cfg.reference_date - cfg.at_risk_days then 'at_risk'
      when a.purchase_count >= cfg.loyal_min_purchases
        and (a.last_purchase_at - a.first_purchase_at) >= cfg.loyal_min_span_days then 'loyal'
      when a.purchase_count >= 2 then 'repeat'
      else 'first_time'
    end as lifecycle_stage,
    case
      when a.purchase_count = 0 then null
      when a.total_spend >= cfg.tier_visionary then 'visionary'
      when a.total_spend >= cfg.tier_innovator then 'innovator'
      when a.total_spend >= cfg.tier_builder   then 'builder'
      else 'explorer'
    end as loyalty_tier,
    cfg.tier_builder, cfg.tier_innovator, cfg.tier_visionary
  from contact c
  join agg a on a.contact_id = c.contact_id
  cross join cfg
  left join pref p on p.contact_id = c.contact_id
  left join acq  q on q.contact_id = c.contact_id
  left join subs s on s.contact_id = c.contact_id
  left join v_contact_consent ce on ce.contact_id = c.contact_id and ce.channel = 'email'
  left join v_contact_consent cs on cs.contact_id = c.contact_id and cs.channel = 'sms'
)
select b.*,
  -- RFM: fixed, explainable thresholds (also shown in the app)
  case when b.purchase_count = 0 then null
       when b.days_since_last_interaction <= 30  then 5
       when b.days_since_last_interaction <= 90  then 4
       when b.days_since_last_interaction <= 180 then 3
       when b.days_since_last_interaction <= 365 then 2 else 1 end as rfm_r,
  case when b.purchase_count = 0 then null
       when b.purchase_count >= 8 then 5 when b.purchase_count >= 5 then 4
       when b.purchase_count >= 3 then 3 when b.purchase_count = 2 then 2 else 1 end as rfm_f,
  case when b.purchase_count = 0 then null
       when b.total_spend >= 1500 then 5 when b.total_spend >= 750 then 4
       when b.total_spend >= 250 then 3 when b.total_spend >= 100 then 2 else 1 end as rfm_m,
  -- Share of paying customers who spent strictly more than this one.
  -- Top decile = less than 10% spent more (ties at the boundary are all included).
  case when b.purchase_count > 0 then
    round((1 - cume_dist() over (partition by (b.purchase_count > 0) order by b.total_spend))::numeric, 4)
  end as share_spending_more
from base b;

-- Cross-sell evidence: of customers who bought from division X, share who also bought Y
create view v_division_affinity as
with p as (select * from v_contact_profile where purchase_count > 0),
d as (select unnest(array['academy','connect','tools']) as division)
select a.division as bought, b.division as also_bought,
  count(*) filter (where (a.division='academy' and p.bought_academy) or (a.division='connect' and p.bought_connect) or (a.division='tools' and p.bought_tools))::int as base_customers,
  count(*) filter (where ((a.division='academy' and p.bought_academy) or (a.division='connect' and p.bought_connect) or (a.division='tools' and p.bought_tools))
                     and ((b.division='academy' and p.bought_academy) or (b.division='connect' and p.bought_connect) or (b.division='tools' and p.bought_tools)))::int as both_customers
from d a cross join d b cross join p
where a.division <> b.division
group by a.division, b.division;

-- Field-level quality per source (from normalisation findings)
create view v_source_quality as
with rows as (
  select 'academy' as source_name, count(*)::int as total_rows from source_academy
  union all select 'connect', count(*)::int from source_connect
  union all select 'tools',   count(*)::int from source_tools
)
select r.source_name, r.total_rows,
  count(d.*) filter (where d.issue = 'missing')::int          as missing_values,
  count(d.*) filter (where d.issue = 'invalid')::int          as invalid_values,
  count(d.*) filter (where d.issue = 'ambiguous_format')::int as ambiguous_values,
  (select count(*)::int from contact_source_link l where l.source_name = r.source_name)  as linked_rows,
  (select count(*)::int from contact_source_link l where l.source_name = r.source_name and l.resolution_status='duplicate') as duplicate_rows
from rows r left join data_issue d on d.source_name = r.source_name
group by r.source_name, r.total_rows;

-- The six required data quality metrics, each with an explicit denominator
create view v_data_quality as
with cfg as (select * from v_crm_config),
src as (
  select (select count(*) from source_academy) + (select count(*) from source_connect) + (select count(*) from source_tools) as total_rows
),
prof as (select * from v_contact_profile),
links as (select * from contact_source_link)
select 1 as metric_no, 'usable_email' as metric_key, 'Contacts with a usable email' as label,
  (select count(*) from prof where email_norm is not null)::int as numerator,
  (select count(*) from prof)::int as denominator, 'active contacts' as denominator_label
union all
select 2, 'valid_consent', 'Contacts with valid marketing consent (any channel)',
  (select count(*) from prof where email_consent='granted' or sms_consent='granted')::int,
  (select count(*) from prof)::int, 'active contacts'
union all
select 3, 'duplicates_consolidated', 'Duplicate source rows found and merged',
  (select count(*) from links where match_method <> 'new_contact')::int,
  (select total_rows from src)::int, 'raw source rows'
union all
select 4, 'unresolved_rows', 'Source rows left unresolved',
  ((select count(*) from links where resolution_status='pending_review')
   + (select total_rows from src) - (select count(*) from links))::int,
  (select total_rows from src)::int, 'raw source rows'
union all
select 5, 'stale_24m', 'Contacts with no meaningful interaction in 24 months',
  (select count(*) from prof, cfg
    where last_meaningful_at is null
       or last_meaningful_at <= (cfg.reference_date - make_interval(months => cfg.stale_months))::date)::int,
  (select count(*) from prof)::int, 'active contacts'
union all
select 6, 'unreachable', 'Contacts reachable on no channel',
  (select count(*) from prof where not email_reachable and not sms_reachable)::int,
  (select count(*) from prof)::int, 'active contacts';

-- =====================================================================
-- SECURITY — the public site reads through server-side code only.
-- RLS on with no policies = the public anon key can read/write nothing.
-- =====================================================================
alter table crm_config enable row level security;
alter table product enable row level security;
alter table source_academy enable row level security;
alter table source_connect enable row level security;
alter table source_tools enable row level security;
alter table contact enable row level security;
alter table contact_identifier enable row level security;
alter table contact_source_link enable row level security;
alter table identity_review enable row level security;
alter table merge_audit enable row level security;
alter table interaction enable row level security;
alter table consent enable row level security;
alter table suppression enable row level security;
alter table segment enable row level security;
alter table journey enable row level security;
alter table data_issue enable row level security;

-- Views run with the owner's rights, so also remove API access for the
-- public roles entirely (only exists on Supabase).
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on all tables in schema public from anon, authenticated;
    revoke all on all sequences in schema public from anon, authenticated;
  end if;
end $$;
