import Link from "next/link";
import { Lock, Plus } from "lucide-react";
import { getAffinity, getConfig, getProfiles, getSegment, getSegments, getSuppressed } from "@/lib/data";
import { evaluate } from "@/lib/segments/engine";
import { CriteriaSchema } from "@/lib/segments/definitions";
import { PageHeader, Panel, cx } from "@/components/ui";
import { DIVISION_NAME, type Division } from "@/lib/types";
import { fmtPct } from "@/lib/format";
import { SegmentBuilder, type BuilderSegment } from "./builder";

export const dynamic = "force-dynamic";
export const metadata = { title: "Segment Studio" };

export default async function SegmentsPage({ searchParams }: { searchParams: Promise<{ open?: string }> }) {
  const { open } = await searchParams;
  const [segments, profiles, cfg, suppressed, affinity] = await Promise.all([getSegments(), getProfiles(), getConfig(), getSuppressed(), getAffinity()]);
  const openSeg = open === "new" ? null : await getSegment(open ?? "second-purchase");
  const initial: BuilderSegment = openSeg
    ? { id: openSeg.segment_id, name: openSeg.name, description: openSeg.description, criteria: CriteriaSchema.parse(openSeg.criteria_json), isSystem: openSeg.is_system }
    : { id: null, name: "New segment", description: "", criteria: { channel: "email", rules: [{ field: "purchase_count", op: "gte", value: 1 }] }, isSystem: false };
  const cities = [...new Set(profiles.map((p) => p.city).filter(Boolean) as string[])].sort();
  const counts = new Map(segments.map((s) => [s.segment_id, evaluate(profiles, CriteriaSchema.parse(s.criteria_json), cfg.reference_date, suppressed).eligible.length]));
  const system = segments.filter((s) => s.is_system);
  const custom = segments.filter((s) => !s.is_system);

  const item = (s: (typeof segments)[number]) => {
    const active = openSeg?.segment_id === s.segment_id;
    return (
      <Link key={s.segment_id} href={`/segments?open=${s.slug ?? s.segment_id}`}
        className={cx("flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm", active ? "bg-white/[0.06] text-ink" : "text-ink-2 hover:bg-white/[0.03] hover:text-ink")}>
        <span className="flex min-w-0 items-center gap-1.5">{s.is_system && <Lock className="h-3 w-3 shrink-0 text-ink-3" />}<span className="truncate">{s.name}</span></span>
        <span className="tnum shrink-0 text-xs text-ink-3">{counts.get(s.segment_id)}</span>
      </Link>
    );
  };

  return (
    <>
      <PageHeader eyebrow="Segment Studio" title="Audiences as rules, not lists"
        description="A segment stores its definition (criteria JSON), never its members. Every time it is opened or exported, the audience is recalculated from current data — consent is enforced on the server for every channel." />
      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        <div className="space-y-4">
          <Panel padded={false} title="Activation segments" subtitle="Counts = eligible after consent">
            <div className="p-1.5">{system.map(item)}</div>
          </Panel>
          <Panel padded={false} title="Your segments" subtitle="Saved in the demo workspace"
            action={<Link href="/segments?open=new" className="rounded-md p-1 text-ink-3 hover:bg-white/5 hover:text-ink" aria-label="New segment"><Plus className="h-4 w-4" /></Link>}>
            <div className="p-1.5">{custom.length ? custom.map(item) : <p className="px-3 py-3 text-xs text-ink-3">None yet. Open any segment and use “Save as new”.</p>}</div>
          </Panel>
          <Panel title="Cross-sell evidence" subtitle="Of customers who bought X, share who also bought Y">
            <table className="w-full text-xs">
              <tbody className="divide-y divide-line-soft">
                {affinity.map((a) => (
                  <tr key={a.bought + a.also_bought}>
                    <td className="py-1.5 text-ink-2">{DIVISION_NAME[a.bought as Division]} → {DIVISION_NAME[a.also_bought as Division]}</td>
                    <td className="tnum py-1.5 text-right text-ink">{fmtPct(a.both_customers, a.base_customers, 0)}</td>
                    <td className="tnum py-1.5 pl-2 text-right text-ink-3">{a.both_customers}/{a.base_customers}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-[11px] leading-relaxed text-ink-3">Segment E is only recommended because a meaningful share of Academy buyers in our own base also buy Connect. With fewer than ~20 co-buyers we would state that evidence is insufficient instead.</p>
          </Panel>
        </div>
        <SegmentBuilder key={openSeg?.segment_id ?? "new"} initial={initial} cities={cities} />
      </div>
    </>
  );
}
