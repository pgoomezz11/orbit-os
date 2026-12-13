# ORBIT OS — Activation plan

All counts are live (recalculated whenever a segment is opened or exported) and shown here at the reference date **1 Dec 2026**. **Consent rule (every segment, every channel, enforced on the server):** the contact's latest dated consent statement for that channel must be *granted*, and they need a usable address. Unknown consent is never treated as granted. On the same day, a withdrawal beats a grant. A marketer cannot switch this off: it is not one of the segment rules.

**Export rule:** CSV with only `orbit_id, display_name, email` (or `phone` for SMS). Spend, lifecycle and consent history never leave the CRM. Cells starting with `= + - @` are neutralised against spreadsheet formula injection. The row count always equals the on-screen eligible count, because both come from the same server function.

## Segment A — Second Purchase Opportunity (working · also the journey audience)

- **Rule:** `purchase_count = 1` AND `days_since_first_purchase ≥ 30` · channel: email
- **Business case:** the second purchase is where the relationship actually starts. 106 of 208 paying customers (51%) have bought only once.
- **Today:** 93 match → 48 lack email consent, 6 have no usable email → **39 eligible**.

## Segment B — ORBIT Reactivation (working)

- **Rule:** `purchase_count ≥ 1` AND no meaningful interaction for ≥ 9 calendar months · channel: email · reactivation suppression applied
- **Business case:** lapsed customers are the cheapest to win back. They already trust the brand.
- **Sequence:** three emails over 3 weeks, then stop.
- **Suppression policy:** anyone who has no meaningful interaction within 60 days of the last email is added to `suppression` (scope `reactivation`) for 12 months. Lapsed for over 24 months → re-permission campaign instead.
- **Today:** **47 eligible**.

## Segment C — Visionary Access (working)

- **Rule:** in the top 10% of paying customers by historical spend: fewer than 10% of payers spent strictly more. Ties at the boundary are all included.
- **Offer:** early access and priority booking. **No discount**: it costs nothing and protects margin. **Today: 10 eligible.**

## Segment D — First Purchase Conversion (working)

- **Rule:** lifecycle = prospect (never completed a purchase), with consent. The only audience where an introductory offer is justified. **Today: 58 eligible.**

## Segment E — Cross-Sell Academy → Connect (working, evidence-gated)

- **Rule:** bought from Academy AND never from Connect.
- **Evidence:** in our own base, 26% of Academy buyers (41/160) also bought a Connect ticket, and 53% of Connect buyers also bought from Academy. The pairing is observed in our data, not assumed. **Today: 58 eligible.**

## Journey — ORBIT Second Purchase Journey

| | |
|---|---|
| **Objective** | Increase the share of first-time customers who make a second purchase |
| **Trigger** | 30 days after the first completed purchase |
| **Entry** | exactly one completed purchase · granted email consent · usable email · not suppressed · not previously enrolled for the same first purchase |
| **Exclusions** | withdrawn / refused / unknown consent · no usable email · already made a second purchase · suppressed |
| **Steps** | wait 30 days → eligibility check → split → email with a complementary product (rule-based) → wait 7 days → second purchase? → if not, one final reminder → end |
| **Control group** | ≈10%, assigned with a stable hash: `FNV-1a(ORBIT ID + journey id) mod 100 < 10`. The same person always lands in the same group, so the assignment is reproducible. Today the split is 1 control / 38 treatment: with 39 eligible, a 10% hash split is expected to give about 4 controls but varies at this size. Lift will only be readable after several monthly cohorts are pooled |
| **Measurement** | second-purchase conversion within 30 days of enrolment; treatment vs control; incremental lift = treatment − control; incremental revenue once there are enough conversions |
| **Status** | **Not yet measured.** ORBIT OS never sends messages, and no outcome is invented |
