/**
 * Rule-based recommendations (no AI model). Each rule states why it fires.
 * Marketing actions are only offered when the contact can legally be
 * reached on the channel; otherwise the reason is shown instead.
 */
import type { Profile, Tier } from "./types";

const NEXT_PRODUCT: Record<string, string> = {
  "AI Fundamentals": "AI Automation Masterclass",
  "AI Automation Masterclass": "AI Productivity Toolkit (Tools)",
  "Build Your First Startup": "Startup Weekend (Connect)",
  "Data Analytics Bootcamp": "Digital Business Strategy",
  "Digital Business Strategy": "Build Your First Startup",
  "No-Code Development": "ORBIT Workspace (Tools)",
  "Founder Meetup": "Build Your First Startup",
  "AI Networking Night": "AI Fundamentals",
  "Startup Weekend": "Founder Pro Toolkit (Tools)",
};

export interface Recommendation { title: string; why: string; channel: "email" | "sms" | "internal"; contactable: boolean; blocker?: string }

export function nextTier(p: Profile): { tier: Tier | null; at: number | null } {
  if (p.purchase_count === 0) return { tier: "explorer", at: null };
  if (p.total_spend < p.tier_builder) return { tier: "builder", at: p.tier_builder };
  if (p.total_spend < p.tier_innovator) return { tier: "innovator", at: p.tier_innovator };
  if (p.total_spend < p.tier_visionary) return { tier: "visionary", at: p.tier_visionary };
  return { tier: null, at: null };
}

function blocker(p: Profile, channel: "email" | "sms"): string | undefined {
  const consent = channel === "email" ? p.email_consent : p.sms_consent;
  const address = channel === "email" ? p.email_norm : p.phone_norm;
  if (consent === "withdrawn") return `${channel} consent was withdrawn`;
  if (consent === "denied") return `${channel} consent was refused`;
  if (consent !== "granted") return `no recorded ${channel} consent (unknown is never treated as granted)`;
  if (!address) return `no usable ${channel === "email" ? "email address" : "phone number"}`;
  return undefined;
}

export function recommendations(p: Profile, lastProduct: string | null, ref: string, crossSellShare: number | null): Recommendation[] {
  const recs: Omit<Recommendation, "contactable" | "blocker">[] = [];
  const daysSinceFirst = p.first_purchase_at ? Math.round((Date.parse(ref) - Date.parse(p.first_purchase_at)) / 86400000) : null;
  if (p.lifecycle_stage === "prospect") recs.push({ title: "Convert to a first purchase", why: "Has registered interest but never completed a purchase.", channel: "email" });
  if (p.purchase_count === 1 && daysSinceFirst != null && daysSinceFirst >= 30)
    recs.push({ title: `Recommend a second purchase${lastProduct && NEXT_PRODUCT[lastProduct] ? `: ${NEXT_PRODUCT[lastProduct]}` : ""}`, why: `One completed purchase, ${daysSinceFirst} days ago. Eligible for the Second Purchase Journey.`, channel: "email" });
  if (p.lifecycle_stage === "lapsed") recs.push({ title: "Consider the reactivation sequence", why: "Paying customer with no meaningful interaction for 9+ months.", channel: "email" });
  if (p.share_spending_more != null && p.share_spending_more < 0.1) recs.push({ title: "Offer early access (Visionary Access)", why: "Top 10% by historical spend. Recognise with access, not a discount.", channel: "email" });
  if (p.bought_academy && !p.bought_connect && crossSellShare != null)
    recs.push({ title: "Invite to a related Connect event", why: `${Math.round(crossSellShare * 100)}% of Academy buyers in our base also bought a Connect ticket.`, channel: "email" });
  if (p.purchase_count > 0 && !p.bought_tools && p.divisions_used >= 1 && p.lifecycle_stage !== "lapsed")
    recs.push({ title: "Suggest a complementary Tools subscription", why: "Active buyer without any ORBIT Tools subscription.", channel: "email" });
  if (p.lifecycle_stage === "at_risk") recs.push({ title: "Check in before the customer lapses", why: "Silent for 90+ days; act before the 9-month lapse threshold.", channel: "email" });
  return recs.map((r) => {
    const b = r.channel === "internal" ? undefined : blocker(p, r.channel as "email" | "sms");
    return { ...r, contactable: !b, blocker: b };
  });
}
