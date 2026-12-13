# AI development log

**Tool used:** Claude (Anthropic), working as an agent in a cloud workspace. It wrote the code, generated the data and ran the tests. **Human role (Pablo):** chose the business (ORBIT), wrote the product brief and the scope limits (2D only, no AI assistant, moderate complexity), and owns the decisions below. Everything in this log is what actually happened. Pablo's own confirmation and notes are in sections 3–5.

## 1. What I asked for and got straight away

- A full brief (`ORBIT OS — Master Product & Development Brief`) plus a scope override that keeps it simple: dark 2D interface, no 3D, no AI assistant, combine screens where useful.
- The model was designed before any screen: `contact`, three raw source tables, `contact_source_link`, `interaction`, `consent`, `segment`, `journey`, plus `contact_identifier`, `identity_review`, `merge_audit`. The added tables are justified in `DATA_MODEL.md`.
- A deterministic generator with a fixed seed that hit the exact row targets (400 / 150 / 120) and recorded every injected defect in a ground-truth file that the pipeline never reads.

## 2. What the AI got confidently wrong, and how it was caught

1. **Row counts overshot the brief.** The first generator run produced 157 Connect and 176 Tools rows instead of 150 and 120. The cross-source customers alone used up the budget. *Caught by:* the generator prints its counts, and they did not match. *Fix:* fewer rows per cross-source person and an exact fill loop. All targets are now hit exactly.
2. **The import was not truly idempotent.** Running it twice created one extra review row: when two existing contacts shared a phone, the "later" contact was picked by `created_at`, which was identical for both. So on the second run the pair was reviewed again, the other way round. *Caught by:* the integration test "a second run changes no counts" failed (`reviews 25 → 26`). It passed on the first attempt only by chance. *Fix:* contacts are now ordered by their first link, and pairs that were both already in the database are not re-reviewed. The test now passes repeatedly.
3. **A control-group figure was invented.** While writing `ACTIVATION_PLAN.md`, the AI wrote "3 control / 36 treatment" before computing it. *Caught by:* re-running the real hash assignment. The actual split is **1 / 38**. *Fix:* the document now states the real number and explains the small-sample variance.
4. **Mobile layouts overflowed.** Tables inside CSS grid cells pushed the page 170–300px wider than a phone screen. *Caught by:* an automated browser check that measures horizontal overflow at 390px. *Fix:* `min-w-0` on grid children, and scroll containers around the wide tables.
5. **The household-phone escalation was labelled "pass 5".** The Identity Lab log showed 4 rows as "pass 5 · pending review", although pass 3 had made that decision. *Caught by:* reading the Identity Lab screenshot. *Fix:* those links now record pass 3.
6. **The Universe graph piled nodes on the centre.** Customers using all three divisions were placed on the ORBIT core node. *Caught by:* screenshot review. *Fix:* a minimum distance from the core and a wider layout.

7. **Unverified figures in the test report.** The first draft listed 19 normalisation tests "+ config". The real count is 20. *Caught by:* re-running Vitest per file before submitting. *Fix:* corrected.

## 3. Decisions that needed human judgement

- **A customer is an individual person** (no B2B accounts): from the brief.
- **Pass 3 merges only when the names agree.** The brief says "merge and flag". The AI proposed that a shared phone with *different* names (a family) must go to review instead, so as not to merge two real people. **Confirmed by Pablo:** I agree. Merging two family members because they share a phone would mix two real customers' histories and consent, which is worse than leaving a duplicate in the review queue.
- **Name-only rows** (no usable email or phone) get their own contact and are never attached to someone else by name.
- **Rows with a phone typed into the name field and no mobile** are left unresolved rather than "fixing" the data.
- **Synthetic phones use the UK Ofcom drama range**, because no Spanish range is reserved for fiction.
- **Public demo writes** are limited to user-created segment definitions. The review queue is read-only.

## 4. What I wrote or fixed myself

- I chose the business (ORBIT and its three divisions), wrote the product brief and decided the scope limits: 2D only, no AI assistant, moderate complexity.
- I deployed the project myself: published the repository on GitHub, created the Supabase database, loaded and validated the data (`npm run validate`, all checks PASS) and deployed it on Vercel.
- I fixed a setup problem on my own machine (the terminal opened in the wrong folder) and checked that the live site works on my phone without login.
- I did not write the application code by hand; Claude generated it, and I reviewed the screens and results.

## 5. One thing I now understand that I did not before

I now understand that a CRM is mainly about identity: before any dashboard, you need rules to decide when two records are the same person, and those rules must be written down so every merge can be explained.

## Remaining limitations

See README → Known limitations.