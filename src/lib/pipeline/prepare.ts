/**
 * Turns raw source rows into comparable, typed values plus the interaction
 * and consent facts each row carries. Pure: no database access.
 */
import {
  cityDisplay, cityKey, displayName, nameKey, normEmail, normPhone,
  parseAmount, parseConsent, parseDate, type ConsentValue,
} from "./normalize";

export type SourceName = "academy" | "connect" | "tools";
export const SOURCE_ORDER: SourceName[] = ["academy", "connect", "tools"];
export const SOURCE_ID_COL: Record<SourceName, string> = {
  academy: "academy_record_id",
  connect: "event_registration_id",
  tools: "billing_record_id",
};

export interface Issue { field: string; issue: "missing" | "invalid" | "ambiguous_format"; raw: string | null }

export interface InteractionFact {
  interaction_type: string;
  occurred_at: string;
  division: SourceName;
  product_name: string | null;
  amount_eur: number | null;
  channel: "online" | "event" | "billing";
  status: string;
  is_purchase: boolean;
  is_meaningful: boolean;
  subscription_id: string | null;
  subscription_status: string | null;
}

export interface ConsentFact { channel: "email" | "sms"; status: ConsentValue; date: string | null }

export interface Prepared {
  key: string; // `${source}:${rowId}`
  source: SourceName;
  rowId: string;
  raw: Record<string, string>;
  email: string | null;
  phone: string | null;
  nameKey: string | null;
  nameRaw: string | null;
  nameDisplay: string | null;
  cityKey: string | null;
  cityDisplay: string | null;
  date: string | null;
  fingerprint: string;
  issues: Issue[];
  interaction: InteractionFact | null;
  consent: ConsentFact | null;
}

const blank = (v: string | undefined | null) => v == null || v.trim() === "";

function fingerprint(source: SourceName, raw: Record<string, string>): string {
  const idCol = SOURCE_ID_COL[source];
  return source + "|" + Object.keys(raw).filter((k) => k !== idCol && k !== "ingested_at").sort()
    .map((k) => (raw[k] ?? "").trim().toLowerCase()).join("|");
}

export function prepareAcademy(raw: Record<string, string>): Prepared {
  const issues: Issue[] = [];
  const email = normEmail(raw.email);
  if (blank(raw.email)) issues.push({ field: "email", issue: "missing", raw: null });
  else if (!email) issues.push({ field: "email", issue: "invalid", raw: raw.email });
  const phone = normPhone(raw.phone);
  if (blank(raw.phone)) issues.push({ field: "phone", issue: "missing", raw: null });
  else if (!phone) issues.push({ field: "phone", issue: "invalid", raw: raw.phone });
  const nk = nameKey(raw.full_name);
  if (!nk) issues.push({ field: "full_name", issue: blank(raw.full_name) ? "missing" : "invalid", raw: raw.full_name ?? null });

  const isPurchase = (raw.record_type ?? "").trim().toLowerCase() === "purchase";
  const dateField = isPurchase ? "purchase_date" : "registration_date";
  const d = parseDate(raw[dateField], ["dmy", "iso"]);
  if (d.issue) issues.push({ field: dateField, issue: d.issue, raw: raw[dateField] ?? null });
  if (isPurchase && !blank(raw.registration_date)) {
    const r = parseDate(raw.registration_date, ["dmy", "iso"]);
    if (r.issue) issues.push({ field: "registration_date", issue: r.issue, raw: raw.registration_date });
  }

  let interaction: InteractionFact | null = null;
  if (d.value) {
    if (isPurchase) {
      const amount = parseAmount(raw.amount_eur);
      if (amount == null) issues.push({ field: "amount_eur", issue: blank(raw.amount_eur) ? "missing" : "invalid", raw: raw.amount_eur ?? null });
      interaction = {
        interaction_type: amount == null ? "data_error" : "course_purchase",
        occurred_at: d.value, division: "academy", product_name: raw.course_name?.trim() || null,
        amount_eur: amount, channel: "online", status: amount == null ? "invalid_amount" : "completed",
        is_purchase: amount != null && amount > 0, is_meaningful: amount != null,
        subscription_id: null, subscription_status: null,
      };
    } else {
      interaction = {
        interaction_type: "course_registration", occurred_at: d.value, division: "academy",
        product_name: raw.course_name?.trim() || null, amount_eur: 0, channel: "online", status: "registered",
        is_purchase: false, is_meaningful: true, subscription_id: null, subscription_status: null,
      };
    }
  }

  const c = parseConsent(raw.consent_email);
  if (!c.recognised) issues.push({ field: "consent_email", issue: "invalid", raw: raw.consent_email });
  const cd = parseDate(raw.consent_date, ["dmy", "iso"]);
  const consent: ConsentFact | null = { channel: "email", status: c.value, date: cd.value };

  return {
    key: `academy:${raw.academy_record_id}`, source: "academy", rowId: raw.academy_record_id, raw,
    email, phone, nameKey: nk, nameRaw: raw.full_name ?? null, nameDisplay: displayName(raw.full_name),
    cityKey: cityKey(raw.city), cityDisplay: cityDisplay(raw.city),
    date: d.value, fingerprint: fingerprint("academy", raw), issues, interaction, consent,
  };
}

const CONNECT_STATUS = ["attended", "no_show", "cancelled"];
export function prepareConnect(raw: Record<string, string>): Prepared {
  const issues: Issue[] = [];
  const phone = normPhone(raw.mobile);
  if (blank(raw.mobile)) issues.push({ field: "mobile", issue: "missing", raw: null });
  else if (!phone) issues.push({ field: "mobile", issue: "invalid", raw: raw.mobile });
  const nk = nameKey(raw.attendee_name);
  if (!nk) issues.push({ field: "attendee_name", issue: blank(raw.attendee_name) ? "missing" : "invalid", raw: raw.attendee_name ?? null });
  const d = parseDate(raw.event_date, ["iso"]);
  if (d.issue) issues.push({ field: "event_date", issue: d.issue, raw: raw.event_date ?? null });
  const status = (raw.attendance_status ?? "").trim().toLowerCase();
  const validStatus = CONNECT_STATUS.includes(status);
  if (!validStatus) issues.push({ field: "attendance_status", issue: "invalid", raw: raw.attendance_status ?? null });
  const price = parseAmount(raw.ticket_price_eur);
  if (price == null) issues.push({ field: "ticket_price_eur", issue: blank(raw.ticket_price_eur) ? "missing" : "invalid", raw: raw.ticket_price_eur ?? null });

  let interaction: InteractionFact | null = null;
  if (d.value) {
    const paid = validStatus && status !== "cancelled" && price != null && price > 0;
    interaction = {
      interaction_type: !validStatus ? "data_error" : status === "attended" ? "event_attended" : status === "no_show" ? "event_no_show" : "event_cancelled",
      occurred_at: d.value, division: "connect", product_name: raw.event_name?.trim() || null,
      amount_eur: paid ? price : 0, channel: "event", status: validStatus ? status : "invalid_status",
      is_purchase: paid, is_meaningful: paid || status === "attended",
      subscription_id: null, subscription_status: null,
    };
  }
  const c = parseConsent(raw.consent_sms);
  if (!c.recognised) issues.push({ field: "consent_sms", issue: "invalid", raw: raw.consent_sms });
  const cd = parseDate(raw.consent_date, ["iso"]);
  return {
    key: `connect:${raw.event_registration_id}`, source: "connect", rowId: raw.event_registration_id, raw,
    email: null, phone, nameKey: nk, nameRaw: raw.attendee_name ?? null, nameDisplay: displayName(raw.attendee_name),
    cityKey: cityKey(raw.city), cityDisplay: cityDisplay(raw.city),
    date: d.value, fingerprint: fingerprint("connect", raw), issues, interaction,
    consent: { channel: "sms", status: c.value, date: cd.value },
  };
}

export function prepareTools(raw: Record<string, string>): Prepared {
  const issues: Issue[] = [];
  const email = normEmail(raw.customer_email);
  if (blank(raw.customer_email)) issues.push({ field: "customer_email", issue: "missing", raw: null });
  else if (!email) issues.push({ field: "customer_email", issue: "invalid", raw: raw.customer_email });
  const d = parseDate(raw.billing_date, ["iso_ts", "iso"]);
  if (d.issue) issues.push({ field: "billing_date", issue: d.issue, raw: raw.billing_date ?? null });
  const billing = (raw.billing_status ?? "").trim().toLowerCase();
  const amount = parseAmount(raw.amount_eur);
  const paidOk = billing === "paid" && amount != null && amount > 0;
  if (billing === "paid" && amount == null) issues.push({ field: "amount_eur", issue: blank(raw.amount_eur) ? "missing" : "invalid", raw: raw.amount_eur ?? null });

  let interaction: InteractionFact | null = null;
  if (d.value) {
    interaction = {
      interaction_type: billing === "paid" ? (paidOk ? "subscription_payment" : "data_error") : "billing_failed",
      occurred_at: d.value, division: "tools", product_name: raw.product_name?.trim() || null,
      amount_eur: paidOk ? amount : 0, channel: "billing", status: billing || "unknown",
      // automated billing is a purchase when it succeeds, but a failed attempt is neither revenue nor engagement
      is_purchase: paidOk, is_meaningful: paidOk,
      subscription_id: raw.subscription_id?.trim() || null,
      subscription_status: (raw.subscription_status ?? "").trim().toLowerCase() || null,
    };
  }
  return {
    key: `tools:${raw.billing_record_id}`, source: "tools", rowId: raw.billing_record_id, raw,
    email, phone: null, nameKey: null, nameRaw: null, nameDisplay: null, cityKey: null, cityDisplay: null,
    date: d.value, fingerprint: fingerprint("tools", raw), issues, interaction, consent: null,
  };
}

export function prepare(source: SourceName, raw: Record<string, string>): Prepared {
  return source === "academy" ? prepareAcademy(raw) : source === "connect" ? prepareConnect(raw) : prepareTools(raw);
}
