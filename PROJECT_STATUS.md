# Project status — 13 Dec 2026

## Done and verified
- Data: 670 synthetic rows (400/150/120), seed 20261201, ground truth in `data/ground_truth.json` + `docs/GROUND_TRUTH.md`.
- Pipeline: 310 contacts, 12 merges, 25 reviews, 5 unattributable; 0 false merges vs ground truth; second run writes nothing.
- 37 tests pass (`npm test`), `npm run validate` all PASS, `next build` passes (lint + types).
- All 10 screens render with live data on desktop (1440px) and mobile (390px): no horizontal overflow, no console errors (Playwright check).
- Browser flow verified: edit segment → save as new → reopen recalculates → CSV rows = on-screen count → SMS channel applies its own consent → delete. Command palette search → Customer 360.

## Pending (needs Pablo)
1. Create GitHub repo and push (history already has meaningful commits).
2. Create Supabase project, run `npm run db:setup` with its `DATABASE_URL`.
3. Import into Vercel, add `DATABASE_URL`, deploy, open the URL on a phone in a private window.
4. Fill in ✍️ sections in `docs/AI_LOG.md`; rehearse `docs/PRESENTATION_SCRIPT.md`.

## Known issues
- Deleting/creating segments is open to any visitor (by design, capped at 100, system segments protected).
- Next.js redirects for merged IDs stream a client-side redirect (works in browsers; `curl` sees 200).

## How to resume
`npm install && npm run db:local` (other terminal) → `.env.local` with local URL → `npm run db:setup` → `npm run dev`.
