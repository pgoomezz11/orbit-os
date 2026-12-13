import Link from "next/link";
import { getConfig, getProfiles } from "@/lib/data";
import { nextTier } from "@/lib/recommend";
import { Avatar, LifecycleBadge, PageHeader, Panel, TierBadge, TIER_STYLE, cx, Bar } from "@/components/ui";
import { fmtDays, fmtEur, fmtPct } from "@/lib/format";
import { TIER_LABEL, TIER_ORDER, type Tier } from "@/lib/types";
import { RankingTable } from "./ranking";

export const dynamic = "force-dynamic";
export const metadata = { title: "Loyalty Club" };

const BENEFITS: Record<Tier, string[]> = {
  explorer: ["Standard community access", "Personalised content recommendations"],
  builder: ["Priority access to selected workshops", "Member-only resources"],
  innovator: ["Early event registration", "Exclusive masterclasses", "Priority support"],
  visionary: ["Private founder experiences", "Exclusive networking", "Premium event access", "First access to new ORBIT products"],
};
const CARD_BG: Record<Tier, string> = {
  explorer: "linear-gradient(140deg, #1b2030 0%, #151925 60%)",
  builder: "linear-gradient(140deg, #1d2140 0%, #151925 65%)",
  innovator: "linear-gradient(140deg, #2a1f4d 0%, #171a2b 65%)",
  visionary: "linear-gradient(140deg, #3a2f1a 0%, #221d2c 55%, #151925 100%)",
};

export default async function LoyaltyPage() {
  const [profiles, cfg] = await Promise.all([getProfiles(), getConfig()]);
  const members = profiles.filter((p) => p.loyalty_tier);
  const threshold: Record<Tier, number> = { explorer: 0.01, builder: cfg.tier_builder, innovator: cfg.tier_innovator, visionary: cfg.tier_visionary };
  const byTier = TIER_ORDER.map((t) => {
    const ps = members.filter((p) => p.loyalty_tier === t);
    return { t, ps, n: ps.length, spend: ps.reduce((s, p) => s + p.total_spend, 0), repeat: ps.filter((p) => p.purchase_count >= 2).length,
      inactive: ps.filter((p) => p.lifecycle_stage === "lapsed" || p.lifecycle_stage === "at_risk").length };
  });
  const totalSpend = byTier.reduce((s, x) => s + x.spend, 0);
  const close = members.map((p) => ({ p, nt: nextTier(p) })).filter(({ p, nt }) => nt.at && nt.at - p.total_spend <= Math.max(60, nt.at * 0.2))
    .sort((a, b) => (a.nt.at! - a.p.total_spend) - (b.nt.at! - b.p.total_spend)).slice(0, 8);
  const slipping = members.filter((p) => (p.loyalty_tier === "innovator" || p.loyalty_tier === "visionary" || p.loyalty_tier === "builder") && (p.lifecycle_stage === "lapsed" || p.lifecycle_stage === "at_risk"))
    .sort((a, b) => b.total_spend - a.total_spend).slice(0, 8);

  return (
    <>
      <PageHeader eyebrow="ORBIT Loyalty Club" title="Recognition, not discounts"
        description={<>Tiers are earned on completed historical spend and kept even when a customer goes quiet — loyalty status is separate from lifecycle. Benefits are access and service, which protect margin. Thresholds live in <code className="font-mono text-xs">crm_config</code>.</>} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {byTier.map(({ t, n, spend }) => (
          <section key={t} className={cx("relative overflow-hidden rounded-2xl border p-5", TIER_STYLE[t].ring)} style={{ background: CARD_BG[t] }}>
            <svg className="pointer-events-none absolute -right-10 -top-10 opacity-[0.12]" width="170" height="170" viewBox="0 0 100 100" aria-hidden>
              <ellipse cx="50" cy="50" rx="46" ry="20" fill="none" stroke={TIER_STYLE[t].dot} strokeWidth="1.2" transform="rotate(-28 50 50)" />
              <ellipse cx="50" cy="50" rx="32" ry="13" fill="none" stroke={TIER_STYLE[t].dot} strokeWidth="1" transform="rotate(-28 50 50)" />
              <circle cx="50" cy="50" r="8" fill={TIER_STYLE[t].dot} />
            </svg>
            <div className={cx("text-[10px] uppercase tracking-[0.2em]", TIER_STYLE[t].text)}>ORBIT · Member</div>
            <div className="mt-6 text-2xl font-semibold tracking-tight">{TIER_LABEL[t]}</div>
            <div className="text-xs text-ink-3">{t === "explorer" ? "First completed purchase" : `From ${fmtEur(threshold[t])} completed spend`}</div>
            <div className="mt-5 flex items-end justify-between">
              <div><div className="tnum text-3xl font-semibold">{n}</div><div className="text-[11px] text-ink-3">members</div></div>
              <div className="text-right"><div className="tnum text-sm">{fmtEur(spend)}</div><div className="text-[11px] text-ink-3">{fmtPct(spend, totalSpend, 0)} of member spend</div></div>
            </div>
            <ul className="mt-4 space-y-1 border-t border-white/10 pt-3 text-xs text-ink-2">{BENEFITS[t].map((b) => <li key={b}>· {b}</li>)}</ul>
          </section>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Panel title="Repeat behaviour by tier" subtitle="Share of members with 2+ purchases">
          <div className="space-y-3">
            {byTier.map(({ t, n, repeat, inactive }) => (
              <div key={t}>
                <div className="mb-1 flex justify-between text-sm"><span className="text-ink-2">{TIER_LABEL[t]}</span><span className="tnum">{fmtPct(repeat, n, 0)}</span></div>
                <Bar value={repeat} max={n} color={TIER_STYLE[t].dot} />
                <div className="mt-1 text-[11px] text-ink-3">{inactive} of {n} currently at risk or lapsed</div>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="Close to the next tier" subtitle="Within 20% (or €60) of the threshold">
          {close.length === 0 ? <p className="text-sm text-ink-3">Nobody is close to a threshold.</p> : (
            <ul className="space-y-2.5">
              {close.map(({ p, nt }) => (
                <li key={p.contact_id}><Link href={`/contacts/${p.contact_id}`} className="block hover:opacity-90">
                  <div className="flex items-center justify-between text-sm"><span className="truncate">{p.display_name}</span><span className="tnum text-xs text-ink-3">{fmtEur(nt.at! - p.total_spend)} to {TIER_LABEL[nt.tier!]}</span></div>
                  <div className="mt-1"><Bar value={p.total_spend} max={nt.at!} color={TIER_STYLE[nt.tier!].dot} /></div>
                </Link></li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="High-value customers going quiet" subtitle="Builder and above, now at risk or lapsed">
          {slipping.length === 0 ? <p className="text-sm text-ink-3">None.</p> : (
            <ul className="divide-y divide-line-soft">
              {slipping.map((p) => (
                <li key={p.contact_id}><Link href={`/contacts/${p.contact_id}`} className="flex items-center gap-2.5 py-2 hover:opacity-90">
                  <Avatar name={p.display_name} id={p.contact_id} size={26} />
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm">{p.display_name}</span><span className="text-[11px] text-ink-3">{fmtDays(p.days_since_last_interaction)}</span></span>
                  <TierBadge tier={p.loyalty_tier} /><LifecycleBadge stage={p.lifecycle_stage} />
                </Link></li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel className="mt-4" padded={false} title="Member ranking" subtitle="By completed historical spend">
        <RankingTable rows={members.map((p) => ({ id: p.contact_id, name: p.display_name, tier: p.loyalty_tier!, lifecycle: p.lifecycle_stage, spend: p.total_spend, purchases: p.purchase_count, next: nextTier(p) }))} />
      </Panel>
      <p className="mt-3 text-[11px] text-ink-3">Historical spend is observed value, not predicted customer lifetime value.</p>
    </>
  );
}
