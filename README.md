# ORBIT OS — Every customer. Every connection. One universe.

ORBIT OS is the CRM of **ORBIT**, a fictional Spanish company that helps ambitious people learn technology (**ORBIT Academy**), build a network (**ORBIT Connect**) and work with digital tools (**ORBIT Tools**). It is a university project for *Build your own CRM — Single Source of Truth* (2026-27).

> **All customer data is synthetic.** Names are invented, emails use the reserved `example.com/.org/.net` domains and phones use the Ofcom drama range `+44 7700 900xxx`, which is reserved for fiction. No message is ever sent.

**Live demo:** `https://<your-project>.vercel.app` (no login) · **Code:** this repository

## The business problem

The same person buys an AI course online with one email, attends a networking night registered only by phone, and subscribes to a tool with a second email. ORBIT's three systems see three different people. So ORBIT double-counts its customers, cannot see who uses more than one division, cannot measure customer value, and risks emailing people who withdrew consent.

ORBIT OS gives every person **one permanent ID**, joins everything they did into one timeline, enforces consent on every audience, and turns the result into segments ORBIT can act on tomorrow.

## What it does

| Screen | Purpose |
|---|---|
| **Command Center** `/` | Unique contacts, paying customers, completed revenue, repeat rate, reachable audience, subscriptions; revenue and acquisition over time; consent-checked opportunities |
| **Customers** `/contacts` | Search (name, email, phone, ORBIT ID), filter, sort, paginate |
| **Customer 360** `/contacts/[id]` | One person: unified timeline from 3 sources, the raw source rows and the rule that linked each, consent history, loyalty, RFM, rule-based next actions |
| **Segment Studio** `/segments` | Rule builder with live count, saved as JSON, recalculated on open, minimal CSV export whose row count equals the on-screen count |
| **Journey Studio** `/journeys` | Second Purchase Journey: trigger, entry, exclusions, 10% stable control group, measurement plan |
| **Identity Lab** `/identity` | The 5 passes with live counts, a real 3-source example, review queue, merge history |
| **Data Quality** `/data-quality` | The six required metrics with explicit denominators and the SQL behind them |
| **Loyalty Club** `/loyalty` | Explorer / Builder / Innovator / Visionary, progress, at-risk high-value customers |
| **Orbit Universe** `/universe` | Interactive 2D graph of customers and the divisions they actually used |

## The data model (one paragraph)

`contact` holds one row per person with an ORBIT-minted UUID. The three raw sources are stored untouched as text. They never point at a contact directly: `contact_source_link` records which source row became which person, by which pass, with what confidence. `interaction` holds everything that happened (one row per source event, unique, so re-imports cannot double revenue). `consent` stores every permission statement; the effective state is computed. Segments and journeys store definitions only. Merged contacts stay in `contact`, pointing at the survivor. Full page: [docs/DATA_MODEL.md](docs/DATA_MODEL.md).

## The identity rule in five lines

1. Same normalised email → same person (high confidence, automatic).
2. No email, same normalised phone → same person (high, automatic).
3. Same phone, different emails, **same name** → merge, flag, audit (medium). Different names → review, never merged.
4. Same name and city, nothing shared → review queue, **never merged** (low).
5. Nothing matched → new contact, counted.

### Verified resolution counts (seed 20261201)

Of **670** source rows: **206** resolved on email, **115** on phone, **20** merged on a shared phone (**12** contact merges), **39** queued for review, **271** unique, **14** exact duplicates absorbed, **5** unattributable.
→ **310** unified contacts. Checked against the ground truth: **0 false merges**; the 13 people still split across two contacts are all in the review queue (`npm run validate`).

## The six quality numbers

| # | Metric | Value | Denominator |
|---|---|---|---|
| 1 | Contacts with a usable email | 266 (85.8%) | 310 active contacts |
| 2 | Contacts with valid marketing consent | 180 (58.1%) | 310 active contacts |
| 3 | Duplicate source rows found and merged | 355 (53.0%) | 670 raw source rows |
| 4 | Source rows left unresolved | 44 (6.6%) | 670 raw source rows |
| 5 | No meaningful interaction in 24 months | 66 (21.3%) | 310 active contacts |
| 6 | Reachable on no channel | 143 (46.1%) | 310 active contacts |

**What the business should do:** almost half the base is unreachable. That is the biggest constraint on growth, so identity capture and re-permission campaigns are worth more than any new segment.

## Segments (live counts at reference date 1 Dec 2026, after consent)

A · Second Purchase Opportunity **39** · B · Reactivation **47** · C · Visionary Access **10** · D · First Purchase Conversion **58** · E · Cross-Sell Academy → Connect **58**. Details: [docs/ACTIVATION_PLAN.md](docs/ACTIVATION_PLAN.md).

## Architecture

Next.js 15 (App Router, TypeScript strict) · Tailwind CSS 4 · Supabase Postgres via `pg` on the server only · Recharts · Vitest · Vercel.
All pages are server components that read SQL views (`v_contact_profile`, `v_data_quality`, …). Only interactive parts (segment builder, graph, search) are client components. The database connection string is a server-only secret. Row Level Security is enabled with no public policies, so the public Supabase API exposes nothing.

```
data/*.csv ──► scripts/db.ts ──► source_* (raw) ──► normalise ─► 5 passes ─► contact / link / interaction / consent
                                                                                    │
                                     SQL views (derived attributes, quality) ◄──────┘ ──► Next.js pages
```

## Setup

```bash
npm install
cp .env.example .env.local          # put your Supabase connection string in DATABASE_URL
npm run db:setup                    # schema + products + segments + raw CSVs + identity resolution
npm run dev                         # http://localhost:3000
```

No Supabase account yet? Run `npm run db:local` in one terminal (embedded Postgres on port 5433) and use `DATABASE_URL=postgres://postgres@127.0.0.1:5433/postgres`.

| Command | What it does |
|---|---|
| `npm run data:generate` | Regenerates the three CSVs + ground truth (deterministic) |
| `npm run db:setup` | Drops and recreates everything, loads and resolves |
| `npm run db:ingest` | Loads new CSV rows and resolves them; safe to repeat (idempotent) |
| `npm test` | 37 unit + integration tests (real Postgres in-process) |
| `npm run validate` | Compares the database with the ground truth |

**Environment variables:** only `DATABASE_URL` (server-side). In Vercel: Settings → Environment Variables → add it → redeploy.

**Deployment:** import the GitHub repository in Vercel, add `DATABASE_URL` (Supabase *Session pooler* URI), deploy. Step-by-step instructions in Spanish: [docs/DEPLOY_ES.md](docs/DEPLOY_ES.md).

## Known limitations

- Review actions (confirm same / different) are not exposed publicly: anonymous visitors must not change the canonical dataset. The queue is read-only.
- Public visitors can create, edit and delete their own segment definitions (capped at 100). That is the only write path.
- Dark theme only; no settings screen and no notification centre (deliberately out of scope).
- Journey results are "not yet measured": nothing has been sent, and no outcome is invented.
- The dataset is small (≈300 people), so cross-sell evidence and percentiles are indicative.
- Phones are UK-format fictional numbers even though ORBIT is Spanish: real Spanish mobile ranges were deliberately avoided.

## What we would build next

A review screen for authenticated staff (confirm/split merges, which the link table already makes reversible), a real campaign send with suppression feedback, and re-permission flows for the 77 contacts whose email consent is unknown.

## Documents

[Data model](docs/DATA_MODEL.md) · [Activation plan](docs/ACTIVATION_PLAN.md) · [AI log](docs/AI_LOG.md) · [Presentation script](docs/PRESENTATION_SCRIPT.md) · [Test report](docs/TEST_REPORT.md) · [Ground truth](docs/GROUND_TRUTH.md)
