/**
 * Normalisation — pure functions. Each one returns null when the input is
 * unusable instead of guessing. Raw values are never modified in the source
 * tables; these produce the comparable values used for matching.
 */

const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;

/** Trim + lowercase + format check. Gmail dots / +tags are NOT removed:
 * we cannot know a provider treats them as the same mailbox, and a wrong
 * merge is worse than a missed one. */
export function normEmail(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const v = raw.trim().toLowerCase();
  if (!v || !EMAIL_RE.test(v)) return null;
  return v;
}

/** The synthetic dataset uses the Ofcom drama range +44 7700 900000–900999,
 * reserved for fiction. Accepted inputs: +44 / 0044 / (+44) prefixes or the
 * national 07700… form, with spaces, dashes, dots or brackets. Output is
 * E.164 (+447700900123). Anything else returns null. */
export const SYNTHETIC_PHONE_RE = /^\+447700900\d{3}$/;
export function normPhone(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  let v = raw.trim().replace(/[\s().\-]/g, "");
  if (!v) return null;
  if (v.startsWith("00")) v = "+" + v.slice(2);
  else if (/^0\d{10}$/.test(v)) v = "+44" + v.slice(1);
  if (!SYNTHETIC_PHONE_RE.test(v)) return null;
  return v;
}

export function stripAccents(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Comparison key for names: trim, collapse spaces, lowercase, no accents.
 * A value that looks like a phone number (digits typed into a name field)
 * is not a name and returns null. */
export function nameKey(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const v = stripAccents(raw).trim().replace(/\s+/g, " ").toLowerCase();
  if (!v || /\d/.test(v) || !/[a-z]/.test(v)) return null;
  return v;
}

/** Display form: original value with whitespace tidied. Case is only fixed
 * when the whole value is upper- or lower-case. Accents are preserved. */
export function displayName(raw: string | null | undefined): string | null {
  if (nameKey(raw) == null) return null;
  const v = raw!.trim().replace(/\s+/g, " ");
  if (v === v.toUpperCase() || v === v.toLowerCase()) {
    return v.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
  }
  return v;
}

/** Score used to pick the best display variant among several source rows:
 * prefer mixed case and accents (the most information-preserving form). */
export function displayQuality(raw: string): number {
  const v = raw.trim();
  let score = 0;
  if (v !== v.toUpperCase() && v !== v.toLowerCase()) score += 2;
  if (/[À-ſ]/.test(v)) score += 1;
  if (!/\s{2,}/.test(raw)) score += 0.5;
  return score;
}

const CITY_CANON: Record<string, string> = {
  madrid: "Madrid", barcelona: "Barcelona", valencia: "Valencia", sevilla: "Sevilla",
  bilbao: "Bilbao", malaga: "Málaga", zaragoza: "Zaragoza", granada: "Granada",
};
export function cityKey(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const v = stripAccents(raw).trim().replace(/\s+/g, " ").toLowerCase();
  return v || null;
}
export function cityDisplay(raw: string | null | undefined): string | null {
  const k = cityKey(raw);
  if (!k) return null;
  return CITY_CANON[k] ?? raw!.trim();
}

export type DateFormat = "dmy" | "iso" | "iso_ts";
export type DateResult = { value: string | null; issue: "missing" | "invalid" | "ambiguous_format" | null };

/** Parses only the explicitly supported formats. Returns YYYY-MM-DD.
 *  dmy    = dd/mm/yyyy (Academy's documented format)
 *  iso    = yyyy-mm-dd
 *  iso_ts = yyyy-mm-ddThh:mm:ssZ (Tools billing system)
 * dd-mm-yyyy is rejected as ambiguous: 04-03-2025 could be 4 March or 3 April. */
export function parseDate(raw: string | null | undefined, allowed: DateFormat[]): DateResult {
  if (raw == null || !raw.trim()) return { value: null, issue: "missing" };
  const v = raw.trim();
  let y: number, m: number, d: number;
  let mt: RegExpMatchArray | null;
  if (allowed.includes("dmy") && (mt = v.match(/^(\d{2})\/(\d{2})\/(\d{4})$/))) {
    [d, m, y] = [Number(mt[1]), Number(mt[2]), Number(mt[3])];
  } else if (allowed.includes("iso") && (mt = v.match(/^(\d{4})-(\d{2})-(\d{2})$/))) {
    [y, m, d] = [Number(mt[1]), Number(mt[2]), Number(mt[3])];
  } else if (allowed.includes("iso_ts") && (mt = v.match(/^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}(:\d{2})?Z$/))) {
    [y, m, d] = [Number(mt[1]), Number(mt[2]), Number(mt[3])];
  } else if (/^\d{2}-\d{2}-\d{4}$/.test(v)) {
    return { value: null, issue: "ambiguous_format" };
  } else {
    return { value: null, issue: "invalid" };
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return { value: null, issue: "invalid" }; // e.g. 31/02/2025
  }
  return { value: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`, issue: null };
}

/** Non-negative euro amount. Accepts "149", "149.00", "149,00", "€149". */
export function parseAmount(raw: string | null | undefined): number | null {
  if (raw == null) return null;
  const v = raw.trim().replace(/€/g, "").replace(/\s/g, "");
  if (!/^\d+([.,]\d{1,2})?$/.test(v)) return null;
  return Number(v.replace(",", "."));
}

export type ConsentValue = "granted" | "denied" | "withdrawn" | "unknown";
/** Maps the many spellings to one state. Blank or unrecognised = unknown,
 * and unknown is never treated as granted. */
export function parseConsent(raw: string | null | undefined): { value: ConsentValue; recognised: boolean } {
  const v = (raw ?? "").trim().toLowerCase();
  if (!v) return { value: "unknown", recognised: true };
  if (["yes", "y", "true", "1", "si", "sí"].includes(v)) return { value: "granted", recognised: true };
  if (["no", "n", "false", "0"].includes(v)) return { value: "denied", recognised: true };
  if (["withdrawn", "revoked", "unsubscribed"].includes(v)) return { value: "withdrawn", recognised: true };
  return { value: "unknown", recognised: false };
}
