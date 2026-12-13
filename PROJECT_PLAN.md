# Project plan

| Phase | Content | Status |
|---|---|---|
| 0 | Read brief + technical guide, data model on paper, decisions | ✅ |
| 1 | Next.js + TS + Tailwind scaffold, git | ✅ (Vercel: needs Pablo's account) |
| 2 | Schema, deterministic synthetic data, ground truth, ingestion | ✅ |
| 3 | Normalisation, 5-pass identity resolution, merge audit, idempotency, tests vs ground truth | ✅ |
| 4 | Customers, Customer 360, Segment Studio + CSV export, Data Quality, consent enforcement | ✅ |
| 5 | Command Center, design system, responsive shell, command palette search | ✅ |
| 6 | Identity Lab, Loyalty Club, Journey Studio, Orbit Universe (2D SVG) | ✅ |
| 7 | Lint, types, unit + integration tests, production build, browser checks (desktop + 390px) | ✅ |
| 8 | GitHub repo, Supabase project, Vercel deploy, live URL check | ⏳ requires Pablo's accounts — see docs/DEPLOY_ES.md |

## Architecture critique (done before building)
- *Supabase JS client vs `pg`:* chose `pg` on the server with one secret connection string. Simpler, gives transactions and SQL views, and keeps the anon key unused (RLS on, no policies). Trade-off: needs the pooler URL on Vercel.
- *Segment evaluation in TS over a ~300-row view* instead of dynamic SQL: no SQL injection surface, one function serves count, preview and export, so the numbers always agree. Would move to SQL at 100k+ contacts.
- *Review actions in public:* not exposed, because anonymous visitors must not change the canonical dataset.
- *React Flow / Framer Motion:* not used. A custom SVG graph and CSS transitions are enough and avoid two dependencies.
