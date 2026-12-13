# Test report — 13 Dec 2026

All results below were produced by actually running the commands in the build environment (local embedded Postgres 17 via PGlite, Node 22).

| Command | Result |
|---|---|
| `npm test` (Vitest) | **37 passed** — 3 files: normalisation (19), identity resolution (8), pipeline against real Postgres (9) + config |
| `npm run validate` | **all PASS**: 670 raw rows · 0 false merges · 13 split people, all in the review queue · 12/12 shared-phone merges · 14/15 duplicates (the 15th duplicates a row with no usable identifier, so it is unresolved too) · 10/10 withdrawn consents |
| `npx tsc --noEmit` | no errors (strict mode) |
| `next build` | success, ESLint and type checks included |
| Idempotency | second `db:ingest`: 0 contacts, 0 links, 0 interactions written; revenue unchanged (€56,287) |
| Browser (Playwright + Chrome, 1440px and 390px, 10 routes) | no console errors, no horizontal overflow |
| Browser flow | Segment B 47 → add rule "spend ≥ 100" → 39 → save as new → reopened shows 39 → CSV download 39 rows (`orbit_id,display_name,email`) → SMS channel 15 → delete OK · ⌘K search "lucia" → 4 results → Enter opens Customer 360 |
| Export | `/api/segments/export?segment=second-purchase` → header + 39 rows = on-screen 39 |

## Bugs found by tests and fixed
- Re-running the import created one duplicate review row (non-deterministic ordering). Found by the idempotency integration test, now fixed.
- Mobile overflow on 4 pages. Found by the overflow check, now fixed.

## Not tested here
- The live Supabase + Vercel deployment (needs the owner's accounts). Run `npm run validate` against Supabase and open the Vercel URL on a phone after deploying.
