# ORBIT OS — permanent project instructions

University CRM project ("Build your own CRM — Single Source of Truth"). Owner: Pablo (founder/product director). Talk to him in **Spanish**; write code, UI and docs in **English**.

## Non-negotiables (academic)
- One ORBIT-minted UUID per person (`contact.contact_id`). Email/phone are matching attributes, never keys.
- Raw sources (`source_*`) are stored as text and never updated. They join to contacts only via `contact_source_link`.
- Identity rule = 5 ordered passes (see `src/lib/pipeline/resolve.ts`). Never merge on name. Pass 3 merges only when names agree.
- Imports are idempotent (unique constraints + never reconsider linked rows). Test: `npm test`.
- Every derived attribute comes from SQL views over `interaction` (`v_contact_profile`). Never type values by hand.
- Consent is enforced in `evaluate()` (server) for every audience and export. Unknown ≠ granted.
- Segments store criteria JSON, never member lists.
- Synthetic data only: example.com/.org/.net emails, +44 7700 900xxx phones. Never real people.
- Never fabricate numbers in docs: compute them (`npm run validate`, SQL) before writing them.

## Architecture
- Next.js 15 App Router, TS strict, Tailwind 4, `pg` on the server only (`src/lib/db.ts`, `server-only`). Single secret: `DATABASE_URL`.
- `src/lib/pipeline/*` normalise → prepare → resolve → ingest (pure functions + one DB transaction).
- `src/lib/data.ts` all queries; `src/lib/segments/*` criteria schema + engine; pages in `src/app/*`.
- `supabase/schema.sql` is the full, re-runnable schema (tables, views, RLS).
- Public writes: only `segment` rows with `is_system=false` (server actions in `src/app/segments/actions.ts`).

## Design rules
Dark only. Tokens in `src/app/globals.css` (@theme). Division colours (validated for CVD on the dark surface): Academy #7C6CF2, Connect #1AA3BF, Tools #D4892A. Status colours are reserved for ok/warn/bad. Components in `src/components/ui.tsx`. CSS transitions only, respect reduced motion. No dead buttons.

## Commands
`npm run db:local` (embedded Postgres :5433) · `npm run db:setup` · `npm run db:ingest` · `npm test` · `npm run validate` · `npm run build`
