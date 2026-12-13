export type Lifecycle = "prospect" | "first_time" | "repeat" | "loyal" | "at_risk" | "lapsed";
export type Tier = "explorer" | "builder" | "innovator" | "visionary";
export type Division = "academy" | "connect" | "tools";

export interface Profile {
  contact_id: string;
  display_name: string | null;
  email_norm: string | null;
  phone_norm: string | null;
  city: string | null;
  first_purchase_at: string | null;
  last_purchase_at: string | null;
  last_meaningful_at: string | null;
  first_seen_at: string | null;
  purchase_count: number;
  total_spend: number;
  avg_order_value: number | null;
  preferred_division: Division | null;
  divisions_used: number;
  bought_academy: boolean;
  bought_connect: boolean;
  bought_tools: boolean;
  used_academy: boolean;
  used_connect: boolean;
  used_tools: boolean;
  active_subscriptions: number;
  acquisition_source: Division | null;
  days_since_last_interaction: number | null;
  tenure_days: number | null;
  email_consent: string;
  sms_consent: string;
  email_reachable: boolean;
  sms_reachable: boolean;
  lifecycle_stage: Lifecycle;
  loyalty_tier: Tier | null;
  tier_builder: number;
  tier_innovator: number;
  tier_visionary: number;
  rfm_r: number | null;
  rfm_f: number | null;
  rfm_m: number | null;
  share_spending_more: number | null;
}

export interface Config {
  reference_date: string;
  at_risk_days: number;
  lapsed_months: number;
  stale_months: number;
  tier_builder: number;
  tier_innovator: number;
  tier_visionary: number;
  loyal_min_purchases: number;
  loyal_min_span_days: number;
}

export const LIFECYCLE_LABEL: Record<Lifecycle, string> = {
  prospect: "Prospect", first_time: "First-time", repeat: "Repeat", loyal: "Loyal", at_risk: "At risk", lapsed: "Lapsed",
};
export const LIFECYCLE_ORDER: Lifecycle[] = ["prospect", "first_time", "repeat", "loyal", "at_risk", "lapsed"];
export const TIER_LABEL: Record<Tier, string> = { explorer: "Explorer", builder: "Builder", innovator: "Innovator", visionary: "Visionary" };
export const TIER_ORDER: Tier[] = ["explorer", "builder", "innovator", "visionary"];
export const DIVISION_COLOR: Record<Division, string> = { academy: "#7C6CF2", connect: "#1AA3BF", tools: "#D4892A" };
export const DIVISION_NAME: Record<Division, string> = { academy: "Academy", connect: "Connect", tools: "Tools" };
