import { getProfiles } from "@/lib/data";
import { PageHeader } from "@/components/ui";
import type { Division } from "@/lib/types";
import { UniverseGraph, type UNode } from "./graph";

export const dynamic = "force-dynamic";
export const metadata = { title: "Orbit Universe" };

export default async function UniversePage() {
  const profiles = await getProfiles();
  const divs: Division[] = ["academy", "connect", "tools"];
  const nodes: UNode[] = profiles.map((p) => ({
    id: p.contact_id, name: p.display_name, spend: p.total_spend, purchases: p.purchase_count, lifecycle: p.lifecycle_stage, tier: p.loyalty_tier,
    used: divs.filter((d) => p[`used_${d}`]), bought: divs.filter((d) => p[`bought_${d}`]), reachable: p.email_reachable, days: p.days_since_last_interaction,
  }));
  const multi = nodes.filter((n) => n.used.length >= 2).length;
  const all3 = nodes.filter((n) => n.used.length === 3).length;
  return (
    <>
      <PageHeader eyebrow="Orbit Universe" title="The customer ecosystem, mapped"
        description={<>Every line is a recorded interaction between a customer and a division — nothing is decorative. {multi} customers orbit two or more divisions, {all3} use all three. Customers between divisions are the cross-selling story; dashed nodes are going quiet.</>} />
      <UniverseGraph nodes={nodes} />
      <p className="mt-3 text-[11px] text-ink-3">Starts with the 50 highest-value customers for readability. Switch focus or filter to explore deeper; at most 140 nodes are drawn at once and the hidden count is always shown. Drag to pan, scroll or use the buttons to zoom.</p>
    </>
  );
}
