"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { LifecycleBadge, TierBadge } from "@/components/ui";
import { TIER_LABEL, type Lifecycle, type Tier } from "@/lib/types";

interface Row { id: string; name: string | null; tier: Tier; lifecycle: Lifecycle; spend: number; purchases: number; next: { tier: Tier | null; at: number | null } }

export function RankingTable({ rows }: { rows: Row[] }) {
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(15);
  const filtered = useMemo(() => rows.map((r, i) => ({ ...r, rank: i + 1 })).filter((r) => (r.name ?? "").toLowerCase().includes(q.toLowerCase())), [rows, q]);
  return (
    <div>
      <div className="border-b border-line-soft p-3">
        <label className="flex max-w-xs items-center gap-2 rounded-lg border border-line bg-bg-2 px-2.5">
          <Search className="h-4 w-4 text-ink-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search members" aria-label="Search members" className="h-8 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-3" />
        </label>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b border-line-soft text-[11px] uppercase tracking-wider text-ink-3"><tr>
            <th className="px-3 py-2.5 text-left">#</th><th className="px-3 py-2.5 text-left">Member</th><th className="px-3 py-2.5 text-left">Tier</th><th className="px-3 py-2.5 text-left">Lifecycle</th>
            <th className="px-3 py-2.5 text-right">Spend</th><th className="px-3 py-2.5 text-right">Purchases</th><th className="px-3 py-2.5 text-right">To next tier</th></tr></thead>
          <tbody className="divide-y divide-line-soft">
            {filtered.slice(0, limit).map((r) => (
              <tr key={r.id} className="hover:bg-white/[0.02]">
                <td className="tnum px-3 py-2 text-ink-3">{r.rank}</td>
                <td className="px-3 py-2"><Link href={`/contacts/${r.id}`} className="hover:underline">{r.name ?? "Unnamed"}</Link></td>
                <td className="px-3 py-2"><TierBadge tier={r.tier} /></td>
                <td className="px-3 py-2"><LifecycleBadge stage={r.lifecycle} /></td>
                <td className="tnum px-3 py-2 text-right">€{r.spend.toLocaleString("en-IE")}</td>
                <td className="tnum px-3 py-2 text-right text-ink-2">{r.purchases}</td>
                <td className="tnum px-3 py-2 text-right text-ink-3">{r.next.at && r.next.tier ? `€${Math.ceil(r.next.at - r.spend).toLocaleString("en-IE")} → ${TIER_LABEL[r.next.tier]}` : "top tier"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {filtered.length > limit && <button onClick={() => setLimit((l) => l + 25)} className="w-full border-t border-line-soft py-2.5 text-xs text-ink-2 hover:bg-white/[0.02] hover:text-ink">Show more ({filtered.length - limit} remaining)</button>}
      {filtered.length === 0 && <p className="py-6 text-center text-xs text-ink-3">No members match.</p>}
    </div>
  );
}
