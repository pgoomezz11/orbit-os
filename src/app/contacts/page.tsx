import Link from "next/link";
import { ChevronLeft, ChevronRight, ArrowDown, ArrowUp } from "lucide-react";
import { getProfiles } from "@/lib/data";
import { Avatar, ConsentPill, DivisionTag, Empty, LifecycleBadge, PageHeader, Panel, Td, Th, TierBadge, cx } from "@/components/ui";
import { fmtDays, fmtEur, shortId } from "@/lib/format";
import { LIFECYCLE_LABEL, LIFECYCLE_ORDER, TIER_LABEL, TIER_ORDER, type Profile } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Customers" };
const PAGE = 25;

type SP = Record<string, string | undefined>;
const SORTS: Record<string, (p: Profile) => number | string> = {
  name: (p) => (p.display_name ?? "~").toLowerCase(),
  spend: (p) => p.total_spend,
  purchases: (p) => p.purchase_count,
  last: (p) => -(p.days_since_last_interaction ?? 99999),
};

function applyFilters(all: Profile[], sp: SP) {
  const q = (sp.q ?? "").trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  const lifecycle = sp.lifecycle?.split(",").filter(Boolean) ?? [];
  return all.filter((p) => {
    if (q) {
      const hit = (p.display_name ?? "").toLowerCase().includes(q) || (p.email_norm ?? "").includes(q) ||
        p.contact_id.includes(q.replace(/^orb-/, "")) || (digits.length >= 4 && (p.phone_norm ?? "").includes(digits));
      if (!hit) return false;
    }
    if (lifecycle.length && !lifecycle.includes(p.lifecycle_stage)) return false;
    if (sp.tier && (sp.tier === "none" ? p.loyalty_tier !== null : p.loyalty_tier !== sp.tier)) return false;
    if (sp.division && !(p as unknown as Record<string, boolean>)[`used_${sp.division}`]) return false;
    if (sp.city && p.city !== sp.city) return false;
    if (sp.consent === "email" && !p.email_reachable) return false;
    if (sp.consent === "sms" && !p.sms_reachable) return false;
    if (sp.consent === "none" && (p.email_reachable || p.sms_reachable)) return false;
    if (sp.minSpend && p.total_spend < Number(sp.minSpend)) return false;
    return true;
  });
}

export default async function ContactsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const all = await getProfiles();
  const cities = [...new Set(all.map((p) => p.city).filter(Boolean) as string[])].sort();
  const sort = sp.sort && sp.sort in SORTS ? sp.sort : "spend";
  const dir = sp.dir === "asc" ? 1 : -1;
  const filtered = applyFilters(all, sp).sort((a, b) => {
    const [x, y] = [SORTS[sort](a), SORTS[sort](b)];
    return (x < y ? -1 : x > y ? 1 : 0) * (sort === "name" ? -dir : dir) || a.contact_id.localeCompare(b.contact_id);
  });
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const rows = filtered.slice((page - 1) * PAGE, page * PAGE);
  const qs = (patch: SP) => {
    const u = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/contacts?${u.toString()}`;
  };
  const sortLink = (key: string, label: string, right?: boolean) => (
    <Link href={qs({ sort: key, dir: sort === key && dir === -1 ? "asc" : "desc", page: "1" })} className={cx("inline-flex items-center gap-1 hover:text-ink", right && "justify-end")}>
      {label}{sort === key && (dir === -1 ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />)}
    </Link>
  );
  const select = "h-9 rounded-lg border border-line bg-surface px-2.5 text-sm text-ink-2 outline-none focus:border-accent";
  const active = ["q", "lifecycle", "tier", "division", "city", "consent", "minSpend"].some((k) => sp[k]);

  return (
    <>
      <PageHeader eyebrow="Customers" title="Customers & prospects"
        description="One row per real person, after identity resolution. Prospects and customers live in the same table, told apart by lifecycle." />
      <form className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-8" action="/contacts">
        <input name="q" defaultValue={sp.q} placeholder="Name, email, phone or ORBIT ID" aria-label="Search"
          className={cx(select, "col-span-2 text-ink placeholder:text-ink-3")} />
        <select name="lifecycle" defaultValue={sp.lifecycle ?? ""} className={select} aria-label="Lifecycle">
          <option value="">All lifecycles</option>
          {LIFECYCLE_ORDER.map((l) => <option key={l} value={l}>{LIFECYCLE_LABEL[l]}</option>)}
          <option value="first_time,repeat,loyal,at_risk,lapsed">All paying</option>
        </select>
        <select name="tier" defaultValue={sp.tier ?? ""} className={select} aria-label="Loyalty tier">
          <option value="">All tiers</option>{TIER_ORDER.map((t) => <option key={t} value={t}>{TIER_LABEL[t]}</option>)}<option value="none">No tier</option>
        </select>
        <select name="division" defaultValue={sp.division ?? ""} className={select} aria-label="Division">
          <option value="">All divisions</option><option value="academy">Academy</option><option value="connect">Connect</option><option value="tools">Tools</option>
        </select>
        <select name="city" defaultValue={sp.city ?? ""} className={select} aria-label="City">
          <option value="">All cities</option>{cities.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select name="consent" defaultValue={sp.consent ?? ""} className={select} aria-label="Consent">
          <option value="">Any reachability</option><option value="email">Email reachable</option><option value="sms">SMS reachable</option><option value="none">Unreachable</option>
        </select>
        <div className="flex gap-2">
          <select name="minSpend" defaultValue={sp.minSpend ?? ""} className={cx(select, "min-w-0 flex-1")} aria-label="Minimum spend">
            <option value="">Any spend</option><option value="100">€100+</option><option value="250">€250+</option><option value="750">€750+</option><option value="1500">€1,500+</option>
          </select>
          <button className="h-9 rounded-lg bg-accent px-3 text-sm font-medium text-white hover:bg-[#7c4ee8]">Apply</button>
        </div>
      </form>

      <Panel padded={false} title={<span className="tnum">{filtered.length} of {all.length} contacts</span>}
        action={active ? <Link href="/contacts" className="text-xs text-ink-3 hover:text-ink">Clear filters</Link> : undefined}>
        {rows.length === 0 ? <div className="p-5"><Empty title="No contacts match these filters">Try removing a filter.</Empty></div> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-sm">
              <thead className="border-b border-line-soft"><tr>
                <Th>{sortLink("name", "Customer")}</Th><Th>ORBIT ID</Th><Th>Lifecycle</Th><Th>Loyalty</Th><Th>Preferred</Th>
                <Th right>{sortLink("spend", "Spend", true)}</Th><Th right>{sortLink("purchases", "Purchases", true)}</Th><Th>{sortLink("last", "Last activity")}</Th><Th>Consent</Th>
              </tr></thead>
              <tbody className="divide-y divide-line-soft">
                {rows.map((p) => (
                  <tr key={p.contact_id} className="group hover:bg-white/[0.02]">
                    <Td>
                      <Link href={`/contacts/${p.contact_id}`} className="flex items-center gap-2.5">
                        <Avatar name={p.display_name} id={p.contact_id} size={28} />
                        <span className="min-w-0"><span className="block max-w-[220px] truncate text-ink group-hover:underline">{p.display_name ?? "Unnamed contact"}</span>
                          <span className="block max-w-[220px] truncate text-xs text-ink-3">{p.email_norm ?? p.phone_norm ?? "no usable identifier"}</span></span>
                      </Link>
                    </Td>
                    <Td className="font-mono text-xs text-ink-3">{shortId(p.contact_id)}</Td>
                    <Td><LifecycleBadge stage={p.lifecycle_stage} /></Td>
                    <Td><TierBadge tier={p.loyalty_tier} /></Td>
                    <Td><DivisionTag division={p.preferred_division} /></Td>
                    <Td right className="text-ink">{fmtEur(p.total_spend)}</Td>
                    <Td right className="text-ink-2">{p.purchase_count}</Td>
                    <Td className="whitespace-nowrap text-ink-2">{fmtDays(p.days_since_last_interaction)}</Td>
                    <Td><div className="flex gap-1"><ConsentPill channel="email" status={p.email_consent} reachable={p.email_reachable} /><ConsentPill channel="sms" status={p.sms_consent} reachable={p.sms_reachable} /></div></Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-line-soft px-4 py-3 text-xs text-ink-3">
          <span>Page {page} of {pages}</span>
          <div className="flex gap-1">
            <Link aria-disabled={page <= 1} href={qs({ page: String(page - 1) })} className={cx("rounded-md border border-line p-1.5", page <= 1 ? "pointer-events-none opacity-40" : "hover:bg-white/5")} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></Link>
            <Link aria-disabled={page >= pages} href={qs({ page: String(page + 1) })} className={cx("rounded-md border border-line p-1.5", page >= pages ? "pointer-events-none opacity-40" : "hover:bg-white/5")} aria-label="Next page"><ChevronRight className="h-4 w-4" /></Link>
          </div>
        </div>
      </Panel>
    </>
  );
}
