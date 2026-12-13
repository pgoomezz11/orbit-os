import { z } from "zod";

// ---- Segment criteria (stored as JSON in segment.criteria_json) -------------
export const FIELD_DEFS = {
  lifecycle_stage: { label: "Lifecycle stage", kind: "set", options: ["prospect", "first_time", "repeat", "loyal", "at_risk", "lapsed"] },
  loyalty_tier: { label: "Loyalty tier", kind: "set", options: ["explorer", "builder", "innovator", "visionary"] },
  purchase_count: { label: "Completed purchases", kind: "number", unit: "" },
  total_spend: { label: "Historical spend", kind: "number", unit: "€" },
  days_since_first_purchase: { label: "Days since first purchase", kind: "number", unit: "days" },
  days_since_last_purchase: { label: "Days since last purchase", kind: "number", unit: "days" },
  days_since_last_interaction: { label: "Days since last interaction", kind: "number", unit: "days" },
  inactive_months: { label: "No meaningful interaction for at least", kind: "number", unit: "months" },
  bought_division: { label: "Bought from division", kind: "set", options: ["academy", "connect", "tools"] },
  not_bought_division: { label: "Never bought from division", kind: "set", options: ["academy", "connect", "tools"] },
  acquisition_source: { label: "Acquisition source", kind: "set", options: ["academy", "connect", "tools"] },
  city: { label: "City", kind: "set", options: [] as string[] },
  active_subscriptions: { label: "Active subscriptions", kind: "number", unit: "" },
  top_spend_percent: { label: "In top % by historical spend", kind: "number", unit: "%" },
} as const;

export type FieldKey = keyof typeof FIELD_DEFS;
export const OPS_BY_KIND = { set: ["in"], number: ["gte", "lte", "eq"] } as const;

export const RuleSchema = z.object({
  field: z.enum(Object.keys(FIELD_DEFS) as [FieldKey, ...FieldKey[]]),
  op: z.enum(["in", "gte", "lte", "eq"]),
  value: z.union([z.number().finite().min(0).max(100000), z.array(z.string().max(40)).max(20)]),
});
export const CriteriaSchema = z.object({
  channel: z.enum(["email", "sms"]),
  rules: z.array(RuleSchema).max(12),
  suppression_scope: z.enum(["reactivation"]).optional(),
});
export type Rule = z.infer<typeof RuleSchema>;
export type Criteria = z.infer<typeof CriteriaSchema>;

export interface SystemSegment {
  slug: string;
  name: string;
  description: string;
  criteria: Criteria;
}

export const SYSTEM_SEGMENTS: SystemSegment[] = [
  {
    slug: "second-purchase",
    name: "A · Second Purchase Opportunity",
    description: "Customers whose first purchase was at least 30 days ago and who have not bought again. Encourage a second transaction with a relevant recommendation.",
    criteria: { channel: "email", rules: [
      { field: "purchase_count", op: "eq", value: 1 },
      { field: "days_since_first_purchase", op: "gte", value: 30 },
    ] },
  },
  {
    slug: "reactivation",
    name: "B · ORBIT Reactivation",
    description: "Previously paying customers with no meaningful interaction for at least nine calendar months. Three-touch sequence; anyone who ignores it is suppressed from reactivation for 12 months.",
    criteria: { channel: "email", suppression_scope: "reactivation", rules: [
      { field: "purchase_count", op: "gte", value: 1 },
      { field: "inactive_months", op: "gte", value: 9 },
    ] },
  },
  {
    slug: "visionary-access",
    name: "C · Visionary Access",
    description: "Top 10% of paying customers by historical spend. Early access and priority booking, never a discount.",
    criteria: { channel: "email", rules: [{ field: "top_spend_percent", op: "lte", value: 10 }] },
  },
  {
    slug: "first-purchase",
    name: "D · First Purchase Conversion",
    description: "Prospects with valid consent who have never completed a purchase. The only audience where an introductory offer is justified.",
    criteria: { channel: "email", rules: [{ field: "lifecycle_stage", op: "in", value: ["prospect"] }] },
  },
  {
    slug: "cross-sell-academy-connect",
    name: "E · Cross-Sell: Academy → Connect",
    description: "Bought an Academy course but never a Connect event. Only recommended where co-purchase evidence in our own base supports it (see evidence panel).",
    criteria: { channel: "email", rules: [
      { field: "bought_division", op: "in", value: ["academy"] },
      { field: "not_bought_division", op: "in", value: ["connect"] },
    ] },
  },
];

export const SECOND_PURCHASE_JOURNEY = {
  journey_id: "second-purchase-journey",
  name: "ORBIT — Second Purchase Journey",
  objective: "Increase the share of first-time customers who complete a second purchase.",
  segment_slug: "second-purchase",
  definition: {
    trigger: "30 days after the first completed purchase",
    entry: ["Exactly one completed purchase", "Valid email marketing consent", "Usable email address", "No applicable suppression", "Not previously enrolled for the same first purchase"],
    exclusions: ["Withdrawn or unknown email consent", "No usable email address", "Already completed a second purchase", "Suppressed contacts"],
    control_group: { share: 0.1, method: "Stable hash of ORBIT ID + journey id; bucket 0–9 of 100 = control" },
    steps: [
      { id: "trigger", type: "trigger", label: "First purchase" },
      { id: "wait30", type: "wait", label: "Wait 30 days" },
      { id: "check1", type: "condition", label: "Still eligible?" },
      { id: "split", type: "split", label: "Treatment 90% / Control 10%" },
      { id: "rec", type: "action", label: "Email: complementary product recommendation" },
      { id: "wait7", type: "wait", label: "Wait 7 days" },
      { id: "check2", type: "condition", label: "Second purchase?" },
      { id: "remind", type: "action", label: "Email: one final reminder" },
      { id: "end", type: "exit", label: "End journey" },
    ],
    measurement: ["Second-purchase conversion within 30 days of enrolment", "Treatment vs control conversion rate", "Incremental lift = treatment − control", "Incremental revenue, once enough conversions exist"],
  },
};
