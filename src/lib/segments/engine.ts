/**
 * Segment engine. Runs on the server only. Consent and channel reachability
 * are applied inside evaluate() after the marketer's rules — they are not
 * rules, so no criteria JSON can switch them off.
 */
import type { Profile } from "../types";
import type { Criteria, Rule } from "./definitions";

const DAY = 86400000;
const daysBetween = (from: string | null, ref: string) => (from ? Math.round((Date.parse(ref) - Date.parse(from)) / DAY) : null);

/** Last meaningful interaction on or before (reference date − N calendar months). */
function inactiveForMonths(p: Profile, months: number, ref: string): boolean {
  if (!p.last_meaningful_at) return true;
  const r = new Date(ref + "T00:00:00Z");
  const cutoff = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() - months, r.getUTCDate()));
  return Date.parse(p.last_meaningful_at) <= cutoff.getTime();
}

function numeric(p: Profile, field: string, ref: string): number | null {
  switch (field) {
    case "purchase_count": return p.purchase_count;
    case "total_spend": return p.total_spend;
    case "days_since_first_purchase": return daysBetween(p.first_purchase_at, ref);
    case "days_since_last_purchase": return daysBetween(p.last_purchase_at, ref);
    case "days_since_last_interaction": return p.days_since_last_interaction;
    case "active_subscriptions": return p.active_subscriptions;
    default: return null;
  }
}

const bought = (p: Profile, d: string) => (d === "academy" ? p.bought_academy : d === "connect" ? p.bought_connect : d === "tools" ? p.bought_tools : false);

export function matchesRule(p: Profile, rule: Rule, ref: string): boolean {
  const list = Array.isArray(rule.value) ? rule.value : [];
  const num = typeof rule.value === "number" ? rule.value : NaN;
  switch (rule.field) {
    case "lifecycle_stage": return list.includes(p.lifecycle_stage);
    case "loyalty_tier": return p.loyalty_tier != null && list.includes(p.loyalty_tier);
    case "acquisition_source": return p.acquisition_source != null && list.includes(p.acquisition_source);
    case "city": return p.city != null && list.includes(p.city);
    case "bought_division": return list.length > 0 && list.every((d) => bought(p, d));
    case "not_bought_division": return list.every((d) => !bought(p, d));
    case "inactive_months": return p.purchase_count >= 0 && inactiveForMonths(p, num, ref);
    case "top_spend_percent":
      // share of paying customers who spent strictly more than this one must be below N%
      return p.share_spending_more != null && p.share_spending_more < num / 100;
    default: {
      const v = numeric(p, rule.field, ref);
      if (v == null || Number.isNaN(num)) return false;
      return rule.op === "gte" ? v >= num : rule.op === "lte" ? v <= num : v === num;
    }
  }
}

export interface Evaluation {
  eligible: Profile[];
  matchedBeforeConsent: number;
  excludedNoConsent: number;
  excludedNoAddress: number;
  excludedSuppressed: number;
}

export function evaluate(profiles: Profile[], criteria: Criteria, ref: string, suppressed: Set<string> = new Set()): Evaluation {
  const matched = profiles.filter((p) => criteria.rules.every((r) => matchesRule(p, r, ref)));
  let noConsent = 0, noAddress = 0, supp = 0;
  const eligible: Profile[] = [];
  for (const p of matched) {
    const consent = criteria.channel === "email" ? p.email_consent : p.sms_consent;
    const address = criteria.channel === "email" ? p.email_norm : p.phone_norm;
    if (consent !== "granted") { noConsent++; continue; }
    if (!address) { noAddress++; continue; }
    if (criteria.suppression_scope && suppressed.has(p.contact_id)) { supp++; continue; }
    eligible.push(p);
  }
  return { eligible, matchedBeforeConsent: matched.length, excludedNoConsent: noConsent, excludedNoAddress: noAddress, excludedSuppressed: supp };
}

/** Stable 0–99 bucket for control-group assignment (FNV-1a hash). */
export function bucket(contactId: string, salt: string): number {
  let h = 0x811c9dc5;
  for (const ch of contactId + "|" + salt) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % 100;
}

export const EXPORT_COLUMNS = { email: ["orbit_id", "display_name", "email"], sms: ["orbit_id", "display_name", "phone"] } as const;
export function exportRows(eligible: Profile[], channel: "email" | "sms"): string[][] {
  return eligible.map((p) => [p.contact_id, p.display_name ?? "", (channel === "email" ? p.email_norm : p.phone_norm) ?? ""]);
}
