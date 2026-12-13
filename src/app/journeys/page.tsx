import Link from "next/link";
import { Zap, Clock, GitBranch, Mail, Flag, ShieldCheck, FlaskConical, CircleSlash, BarChart3 } from "lucide-react";
import { getConfig, getProfiles, getSuppressed } from "@/lib/data";
import { bucket, evaluate } from "@/lib/segments/engine";
import { SECOND_PURCHASE_JOURNEY, SYSTEM_SEGMENTS } from "@/lib/segments/definitions";
import { PageHeader, Panel, cx } from "@/components/ui";
import { fmtPct } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Journey Studio" };

function Node({ icon: Icon, kind, title, detail, tone = "default" }: { icon: typeof Zap; kind: string; title: string; detail?: string; tone?: "default" | "accent" | "ok" | "muted" | "warn" }) {
  return (
    <div className={cx("w-full max-w-sm rounded-xl border bg-surface px-4 py-3",
      tone === "accent" ? "border-accent/50" : tone === "ok" ? "border-ok/40" : tone === "warn" ? "border-warn/40" : tone === "muted" ? "border-line-soft opacity-80" : "border-line")}>
      <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.14em] text-ink-3"><Icon className="h-3.5 w-3.5" />{kind}</div>
      <div className="mt-1 text-sm font-medium text-ink">{title}</div>
      {detail && <div className="mt-0.5 text-xs text-ink-3">{detail}</div>}
    </div>
  );
}
const Line = ({ label }: { label?: string }) => (
  <div className="flex flex-col items-center"><div className="h-5 w-px bg-line" />{label && <span className="rounded bg-bg px-1.5 text-[10px] text-ink-3">{label}</span>}{label && <div className="h-3 w-px bg-line" />}</div>
);

export default async function JourneysPage() {
  const [profiles, cfg, suppressed] = await Promise.all([getProfiles(), getConfig(), getSuppressed()]);
  const seg = SYSTEM_SEGMENTS.find((s) => s.slug === "second-purchase")!;
  const ev = evaluate(profiles, seg.criteria, cfg.reference_date, suppressed);
  const control = ev.eligible.filter((p) => bucket(p.contact_id, SECOND_PURCHASE_JOURNEY.journey_id) < 10);
  const treatment = ev.eligible.length - control.length;
  const ref = Date.parse(cfg.reference_date);
  const alreadyRepeat = profiles.filter((p) => p.purchase_count >= 2 && p.first_purchase_at && ref - Date.parse(p.first_purchase_at) >= 30 * 86400000).length;
  const tooRecent = profiles.filter((p) => p.purchase_count === 1 && p.first_purchase_at && ref - Date.parse(p.first_purchase_at) < 30 * 86400000).length;
  const j = SECOND_PURCHASE_JOURNEY.definition;

  return (
    <>
      <PageHeader eyebrow="Journey Studio" title={SECOND_PURCHASE_JOURNEY.name}
        description={<>{SECOND_PURCHASE_JOURNEY.objective} A planning and simulation view: ORBIT OS never sends emails, SMS or messages. Audience: <Link href="/segments?open=second-purchase" className="text-ink underline-offset-2 hover:underline">Segment A</Link>, recalculated live.</>} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["Eligible today", ev.eligible.length, "after consent, address and suppression"],
          ["Treatment (≈90%)", treatment, "would receive the sequence"],
          ["Control (≈10%)", control.length, "receive nothing — the baseline"],
          ["Excluded: no consent / address", ev.excludedNoConsent + ev.excludedNoAddress, `of ${ev.matchedBeforeConsent} first-time customers matching`],
        ].map(([l, v, s]) => (
          <div key={l as string} className="rounded-xl border border-line bg-surface/70 px-4 py-3.5"><div className="text-xs text-ink-2">{l}</div><div className="tnum mt-1.5 text-2xl font-semibold">{v}</div><div className="mt-0.5 text-[11px] text-ink-3">{s}</div></div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_400px]">
        <Panel title="Journey map" subtitle="Trigger → conditions → waits → planned actions → exit">
          <div className="flex flex-col items-center py-2">
            <Node icon={Zap} kind="Trigger" title="First completed purchase" detail="Event: first row with is_purchase = true" tone="accent" />
            <Line />
            <Node icon={Clock} kind="Wait" title="Wait 30 days" detail={j.trigger} />
            <Line />
            <Node icon={ShieldCheck} kind="Entry check" title="Still eligible?" detail="Exactly 1 purchase · granted email consent · usable email · not suppressed · not enrolled before" />
            <Line label="yes" />
            <Node icon={GitBranch} kind="Split" title="Stable random assignment" detail="hash(ORBIT ID + journey id) mod 100 → 0–9 control, 10–99 treatment" tone="warn" />
            <div className="mt-0 grid w-full max-w-2xl grid-cols-2 gap-4">
              <div className="flex flex-col items-center">
                <Line label="10% control" />
                <Node icon={CircleSlash} kind="Control" title="No campaign" detail={`${control.length} contacts today`} tone="muted" />
                <Line />
                <Node icon={BarChart3} kind="Measure" title="Baseline conversion" detail="Second purchase within 30 days, organically" tone="muted" />
              </div>
              <div className="flex flex-col items-center">
                <Line label="90% treatment" />
                <Node icon={Mail} kind="Planned action" title="Email: complementary product" detail="Rule-based next product for their first purchase" />
                <Line />
                <Node icon={Clock} kind="Wait" title="Wait 7 days" />
                <Line />
                <Node icon={GitBranch} kind="Condition" title="Second purchase yet?" detail="yes → exit as converted" />
                <Line label="no, still eligible" />
                <Node icon={Mail} kind="Planned action" title="Email: one final reminder" />
              </div>
            </div>
            <Line />
            <Node icon={Flag} kind="Exit" title="End journey" detail="On second purchase, consent withdrawal, suppression, or after the reminder" tone="ok" />
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel title="Entry criteria">
            <ul className="space-y-1.5 text-sm text-ink-2">{j.entry.map((e) => <li key={e} className="flex gap-2"><span className="text-ok">✓</span>{e}</li>)}</ul>
          </Panel>
          <Panel title="Exclusions" subtitle="Counted today">
            <ul className="space-y-1.5 text-sm text-ink-2">
              <li className="flex justify-between"><span>Withdrawn, refused or unknown email consent</span><b className="tnum font-medium text-ink">{ev.excludedNoConsent}</b></li>
              <li className="flex justify-between"><span>Consent but no usable email</span><b className="tnum font-medium text-ink">{ev.excludedNoAddress}</b></li>
              <li className="flex justify-between"><span>Already made a second purchase</span><b className="tnum font-medium text-ink">{alreadyRepeat}</b></li>
              <li className="flex justify-between"><span>Suppressed contacts</span><b className="tnum font-medium text-ink">{ev.excludedSuppressed}</b></li>
              <li className="flex justify-between text-ink-3"><span>Not yet 30 days since first purchase</span><b className="tnum font-medium">{tooRecent}</b></li>
            </ul>
          </Panel>
          <Panel title="Control group" subtitle={j.control_group.method}>
            <p className="text-sm text-ink-2">The same contact always lands in the same bucket, so assignment is reproducible and cannot be gamed. Today: {control.length} of {ev.eligible.length} ({fmtPct(control.length, ev.eligible.length, 0)}).</p>
          </Panel>
          <Panel title="Measurement plan" action={<span className="inline-flex items-center gap-1 rounded-md border border-line px-1.5 py-0.5 text-[11px] text-ink-3"><FlaskConical className="h-3 w-3" />Not yet measured</span>}>
            <ul className="space-y-1.5 text-sm text-ink-2">{j.measurement.map((m) => <li key={m}>· {m}</li>)}</ul>
            <p className="mt-3 rounded-lg bg-white/[0.03] px-3 py-2 text-xs text-ink-3">No campaign has run, so no conversion, lift or revenue is shown. Lift = treatment conversion − control conversion, read after the 30-day window.</p>
          </Panel>
        </div>
      </div>
    </>
  );
}
