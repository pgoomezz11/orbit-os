# ORBIT OS — Data model (one page)

**What is a customer?** One individual person, either a prospect or a buyer. B2B accounts are out of scope.

```mermaid
erDiagram
  contact ||--o{ contact_identifier : "known emails / phones"
  contact ||--o{ contact_source_link : "resolved from"
  contact ||--o{ interaction : "did"
  contact ||--o{ consent : "permitted"
  contact ||--o| contact : "merged_into (alias)"
  contact ||--o{ merge_audit : "survived / died"
  contact ||--o{ identity_review : "possible match"
  source_academy ||--o| contact_source_link : "row → person"
  source_connect ||--o| contact_source_link : "row → person"
  source_tools   ||--o| contact_source_link : "row → person"
  segment ||--o{ journey : "audience of"
```

| Table | One row is | Key | Why it exists |
|---|---|---|---|
| `contact` | one person | `contact_id` UUID, minted by ORBIT OS | The single identity. Email and phone are attributes, never keys. `merged_into_contact_id` keeps dead IDs resolvable |
| `contact_identifier` | one email or phone of a person | unique email; phone `(value, contact)` | A person can have several emails; a phone can be shared by a family |
| `source_academy` | one Academy row as received | `academy_record_id` | Raw, all text, never updated |
| `source_connect` | one event registration | `event_registration_id` | Raw. **No email column** |
| `source_tools` | one billing record | `billing_record_id` | Raw. Email only, no name or phone |
| `contact_source_link` | one resolution decision | unique `(source_name, source_row_id)` | Answers "why is this one person?": pass, method, score, confidence, status, evidence |
| `interaction` | one thing that happened | unique `(source_name, source_row_id)` | Timeline + all derived attributes. Flags `is_purchase` and `is_meaningful` |
| `consent` | one permission statement | unique `(source, row, channel)` | Effective consent computed in `v_contact_consent` |
| `identity_review` | one ambiguous match | — | Never merged automatically |
| `merge_audit` | one merge | unique `merged_contact_id` | Which ID died, which survived, why |
| `segment` / `journey` | a definition | UUID / text | Criteria JSON only — never member lists |
| `product`, `crm_config`, `suppression`, `data_issue` | catalogue, thresholds, suppressions, field findings | | Configurable assumptions and evidence |

**Cardinality, said out loud.** One contact has many interactions; an interaction belongs to exactly one contact. One contact has many source links; a source row resolves to **at most one** contact. Source tables never point at contacts directly: the join is a decision, and decisions get recorded in the link table.

## The identity rule and its counts (670 rows)

| Pass | Rule | Confidence | Rows |
|---|---|---|---|
| 1 | Exact normalised email | High · automatic | 206 |
| 2 | No email, exact normalised phone | High · automatic | 115 |
| 3 | Same phone, different emails, same name → merge + flag + audit (different names → review) | Medium | 20 rows · 12 merges |
| 4 | Same name + city, nothing shared → review queue | Low · never merged | 39 rows |
| 5 | Nothing matched → new contact | — | 271 |
| — | Exact duplicates absorbed / unattributable | | 14 / 5 |

**Normalisation:** email trim + lowercase (dots and +tags kept); phone to E.164 inside the documented synthetic range, otherwise null; names compared without case, accents or extra spaces (original kept for display); dates parsed only in documented formats (`dd/mm/yyyy`, `yyyy-mm-dd`, ISO timestamp); `dd-mm-yyyy` rejected as ambiguous. Nothing is guessed.

**Idempotent:** rows already linked are never reconsidered, and every insert is unique-constrained. A second run writes nothing (tested).

**Derived attributes** (view `v_contact_profile`, reference date in `crm_config`): first/last purchase, last meaningful interaction, purchase count, historical spend, AOV, preferred division, divisions used, active subscriptions, acquisition source, tenure, reachability, lifecycle, loyalty tier, RFM, spend percentile.
