import Link from "next/link";
import { ArrowUpRight, Sparkles, RotateCcw, Crown, Shuffle, Fingerprint } from "lucide-react";
import { getConfig, getMonthly, getProfiles, getRecentActivity, getSuppressed, getIdentityOverview } from "@/lib/data";
import { evaluate } from "@/lib/segments/engine";
import { SYSTEM_SEGMENTS } from "@/lib/segments/definitions";
import { AcquisitionChart, RevenueChart } from "@/components/charts";
import { Bar, DivisionTag, Metric, PageHeader, Panel, cx } from "@/components/ui";
import { fmtDate, fmtEur, fmtNum, fmtPct } from "@/lib/format";
import { DIVISION_COLOR, DIVISION_NAME, LIFECYCLE_LABEL, LIFECYCLE_ORDER, TIER_LABEL, TIER_ORDER } from "@/lib/types";

export const dynamic = "force-dynamic";
const RANGES = { "12m": "Last 12 months", "24m": "Last 24 months", all: "All time" } as const;
type Range = keyof typeof RANGES;

const TYPE_LABEL: Record<string, string> = {
  course_purchase: "bought", course_registration: "registered for", event_attended: "attended", event_no_show: "bought a ticket for",
  subscription_payment: "paid for",
};

export default async function CommandCenter({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const sp = await searchParams;
  const range: Range = sp.range && sp.range in RANGES ? (sp.range as Range) : "24m";
  const [cfg, profiles, suppressed, recent, idOv] = await Promise.all([getConfig(), getProfiles(), getSuppressed(), getRecentActivity(6), getIdentityOverview()]);
  const ref = new Date(cfg.reference_date + "T00:00:00Z");
  const from = range === "all" ? null : new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() - (range === "12m" ? 12 : 24), 1)).toISOString().slice(0, 10);
  const monthly = await getMonthly(from);

  const paying = profiles.filter((p) => p.purchase_count > 0);
  const repeat = paying.filter((p) => p.purchase_count >= 2);
  const revenue = profiles.reduce((s, p) => s + p.total_spend, 0);
  const periodRevenue = monthly.reduce((s, m) => s + m.academy + m.connect + m.tools, 0);
  const periodNew = monthly.reduce((s, m) => s + m.new_contacts, 0);
  const reachable = profiles.filter((p) => p.email_reachable || p.sms_reachable).length;
  const subs = profiles.reduce((s, p) => s + p.active_subscriptions, 0);
  const byDivision = (["academy", "connect", "tools"] as const).map((d) => ({ d, v: monthly.reduce((s, m) => s + m[d], 0) }));
  const maxDiv = Math.max(...byDivision.map((x) => x.v), 1);
  const lifecycle = LIFECYCLE_ORDER.map((l) => ({ l, n: profiles.filter((p) => p.lifecycle_stage === l).length }));
  const tiers = TIER_ORDER.map((t) => ({ t, n: profiles.filter((p) => p.loyalty_tier === t).length }));

  const seg = (slug: string) => evaluate(profiles, SYSTEM_SEGMENTS.find((s) => s.slug === slug)!.criteria, cfg.reference_date, suppressed);
  const openReviews = idOv.reviews.filter((r) => r.review_status === "open").length;
  const opportunities = [
    { icon: Sparkles, title: "Second-purchase onboarding", text: "First purchase 30+ days ago, no second", ev: seg("second-purchase"), href: "/segments?open=second-purchase" },
    { icon: RotateCcw, title: "Reactivation", text: "Paying customers silent for 9+ months", ev: seg("reactivation"), href: "/segments?open=reactivation" },
    { icon: Crown, title: "Visionary access", text: "Top 10% by historical spend", ev: seg("visionary-access"), href: "/segments?open=visionary-access" },
    { icon: Shuffle, title: "Cross-sell Academy → Connect", text: "Bought a course, never an event", ev: seg("cross-sell-academy-connect"), href: "/segments?open=cross-sell-academy-connect" },
  ];

  return (
    <>
      <PageHeader eyebrow="Command Center" title="Welcome back to ORBIT."
        description={<>A live view of the unified customer base. Figures are calculated from the database as of the reference date <b className="font-medium text-ink">{fmtDate(cfg.reference_date)}</b>.</>}
        actions={
          <div className="flex rounded-lg border border-line bg-surface p-0.5 text-xs" role="group" aria-label="Date range">
            {(Object.keys(RANGES) as Range[]).map((r) => (
              <Link key={r} href={`/?range=${r}`} scroll={false} aria-pressed={r === range}
                className={cx("rounded-md px-2.5 py-1.5", r === range ? "bg-white/[0.08] text-ink" : "text-ink-3 hover:text-ink-2")}>{RANGES[r]}</Link>
            ))}
          </div>
        } />

      <div className="mb-2 text-[11px] uppercase tracking-[0.12em] text-ink-3">Current customer base · not affected by the date range</div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Metric label="Unique contacts" value={fmtNum(profiles.length)} sub={`${fmtNum(profiles.length - paying.length)} prospects`} href="/contacts"
          hint="Active canonical contacts after identity resolution. Merged identifiers are not counted." />
        <Metric label="Paying customers" value={fmtNum(paying.length)} sub={fmtPct(paying.length, profiles.length) + " of contacts"} href="/contacts?lifecycle=first_time,repeat,loyal,at_risk,lapsed"
          hint="Contacts with at least one completed paid purchase (course, paid ticket or successful billing)." />
        <Metric label="Completed revenue" value={fmtEur(revenue)} sub="all-time, observed" tone="accent"
          hint="Sum of completed purchases. Failed billing, cancelled tickets and rows with invalid amounts are excluded. Historical, not predicted." />
        <Metric label="Repeat purchase rate" value={fmtPct(repeat.length, paying.length)} sub={`${repeat.length} of ${paying.length} customers`}
          hint="Paying customers with 2+ completed purchases ÷ all paying customers." />
        <Metric label="Reachable audience" value={fmtNum(reachable)} sub={fmtPct(reachable, profiles.length) + " email or SMS"} href="/data-quality"
          hint="Contacts with granted consent AND a usable address on at least one channel. Unknown consent is never counted." />
        <Metric label="Active subscriptions" value={fmtNum(subs)} sub="ORBIT Tools"
          hint="Subscriptions whose latest successful billing record has status active." />
      </div>

      <div className="mt-6 mb-2 text-[11px] uppercase tracking-[0.12em] text-ink-3">{RANGES[range]} · responds to the date range</div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2" title="Completed revenue by month" subtitle={`${fmtEur(periodRevenue)} in period · stacked by division`}>
          <RevenueChart data={monthly} />
        </Panel>
        <Panel title="Revenue by division" subtitle={`${RANGES[range]}`}>
          <div className="space-y-4 pt-1">
            {byDivision.map(({ d, v }) => (
              <div key={d}>
                <div className="mb-1.5 flex items-center justify-between text-sm"><DivisionTag division={d} /><span className="tnum text-ink">{fmtEur(v)}</span></div>
                <Bar value={v} max={maxDiv} color={DIVISION_COLOR[d]} />
                <div className="mt-1 text-[11px] text-ink-3">{fmtPct(v, periodRevenue)} of period revenue</div>
              </div>
            ))}
          </div>
        </Panel>
        <Panel className="lg:col-span-2" title="Customer acquisition" subtitle={`${fmtNum(periodNew)} contacts first seen in period (first interaction date)`}>
          <AcquisitionChart data={monthly} />
        </Panel>
        <Panel title="Recent customer activity" subtitle="Latest meaningful interactions">
          <ul className="-my-1 divide-y divide-line-soft">
            {recent.map((r, i) => (
              <li key={i} className="py-2">
                <Link href={`/contacts/${r.contact_id}`} className="group flex items-start gap-2.5">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-[3px]" style={{ background: DIVISION_COLOR[r.division as "academy"] }} />
                  <span className="min-w-0 flex-1 text-[13px] leading-snug text-ink-2">
                    <span className="text-ink group-hover:underline">{r.display_name ?? "Unnamed"}</span> {TYPE_LABEL[r.interaction_type] ?? r.interaction_type} {r.product_name}
                    <span className="block text-[11px] text-ink-3">{fmtDate(r.occurred_at)}{r.amount_eur ? ` · ${fmtEur(r.amount_eur)}` : ""}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="mt-6 mb-2 text-[11px] uppercase tracking-[0.12em] text-ink-3">Opportunities · consent-checked audiences you can act on</div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {opportunities.map((o) => (
          <Link key={o.title} href={o.href} className="group rounded-xl border border-line bg-surface/70 p-4 transition-colors hover:border-accent/50">
            <div className="flex items-center justify-between"><o.icon className="h-4 w-4 text-[#b9a5ff]" /><ArrowUpRight className="h-4 w-4 text-ink-3 group-hover:text-ink" /></div>
            <div className="tnum mt-3 text-2xl font-semibold">{o.ev.eligible.length}</div>
            <div className="text-sm text-ink">{o.title}</div>
            <div className="mt-1 text-xs text-ink-3">{o.text}. {o.ev.matchedBeforeConsent - o.ev.eligible.length} more match but cannot be emailed.</div>
          </Link>
        ))}
        <Link href="/identity#review" className="group rounded-xl border border-warn/25 bg-warn/[0.04] p-4 transition-colors hover:border-warn/50">
          <div className="flex items-center justify-between"><Fingerprint className="h-4 w-4 text-warn" /><ArrowUpRight className="h-4 w-4 text-ink-3 group-hover:text-ink" /></div>
          <div className="tnum mt-3 text-2xl font-semibold">{openReviews}</div>
          <div className="text-sm text-ink">Identities to review</div>
          <div className="mt-1 text-xs text-ink-3">Possible duplicates the engine refused to merge automatically.</div>
        </Link>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Panel title="Lifecycle distribution" subtitle="Mutually exclusive · lapsed and at-risk take precedence">
          <div className="space-y-2.5">
            {lifecycle.map(({ l, n }) => (
              <Link key={l} href={`/contacts?lifecycle=${l}`} className="grid grid-cols-[88px_1fr_64px] items-center gap-3 text-sm hover:text-ink">
                <span className="text-ink-2">{LIFECYCLE_LABEL[l]}</span><Bar value={n} max={profiles.length} /><span className="tnum text-right text-ink">{n} <span className="text-ink-3">· {fmtPct(n, profiles.length, 0)}</span></span>
              </Link>
            ))}
          </div>
        </Panel>
        <Panel title="Loyalty tier distribution" subtitle="Paying customers only · based on completed historical spend" action={<Link href="/loyalty" className="text-xs text-ink-3 hover:text-ink">Loyalty Club →</Link>}>
          <div className="space-y-2.5">
            {tiers.map(({ t, n }, i) => (
              <Link key={t} href={`/contacts?tier=${t}`} className="grid grid-cols-[88px_1fr_64px] items-center gap-3 text-sm">
                <span className="text-ink-2">{TIER_LABEL[t]}</span><Bar value={n} max={paying.length} color={["#5b5f86", "#6f68c9", "#8b6cf0", "#b79cff"][i]} /><span className="tnum text-right text-ink">{n}</span>
              </Link>
            ))}
            <p className="pt-1 text-xs text-ink-3">{profiles.length - paying.length} prospects hold no earned tier. Visionary from {fmtEur(cfg.tier_visionary)}.</p>
          </div>
        </Panel>
      </div>
      <p className="mt-4 text-[11px] text-ink-3">Divisions: {Object.values(DIVISION_NAME).join(", ")}. No growth percentages are shown because the dataset has no real comparison period.</p>
    </>
  );
}
