const eur0 = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const eur2 = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", minimumFractionDigits: 2 });
const num = new Intl.NumberFormat("en-IE");
export const fmtEur = (v: number | null | undefined, cents = false) => (v == null ? "—" : (cents ? eur2 : eur0).format(v));
export const fmtNum = (v: number | null | undefined) => (v == null ? "—" : num.format(v));
export const fmtPct = (n: number, d: number, digits = 1) => (d === 0 ? "—" : `${((n / d) * 100).toFixed(digits)}%`);
export function fmtDate(v: string | null | undefined) {
  if (!v) return "—";
  const d = new Date(v.slice(0, 10) + "T00:00:00Z");
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
export const shortId = (id: string) => `ORB-${id.slice(0, 8).toUpperCase()}`;
export function fmtDays(d: number | null | undefined) {
  if (d == null) return "never";
  if (d < 1) return "today";
  if (d < 60) return `${d} days ago`;
  if (d < 730) return `${Math.round(d / 30.4)} months ago`;
  return `${(d / 365).toFixed(1)} years ago`;
}
export const initials = (name: string | null) =>
  (name ?? "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
