import Link from "next/link";
import { ArrowRight, GitMerge, AlertTriangle, Database, Cpu, Users } from "lucide-react";
import { getContactDetail, getIdentityOverview, getUnificationExample } from "@/lib/data";
import { DivisionTag, Panel, PageHeader, Td, Th, cx, Code } from "@/components/ui";
import { fmtNum, shortId } from "@/lib/format";
import { DIVISION_COLOR, DIVISION_NAME, type Division } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Identity Lab" };

const PASSES = [
  { pass: 1, rule: "Exact match on normalised email", conf: "High", action: "Resolve automatically", methods: ["email_exact"] },
  { pass: 2, rule: "No usable email · exact match on normalised phone", conf: "High", action: "Resolve automatically", methods: ["phone_exact"] },
  { pass: 3, rule: "Same phone, different emails", conf: "Medium", action: "Merge + flag + audit, only if names agree; else escalate", methods: ["phone_conflict"] },
  { pass: 4, rule: "Same name + city, no shared email or phone", conf: "Low", action: "Review queue — never merged", methods: [] },
  { pass: 5, rule: "Nothing matched", conf: "—", action: "New contact, counted", methods: ["new_contact"] },
];
const REASON: Record<string, string> = {
  same_name_city: "Same name + city, nothing shared",
  shared_phone_different_names: "Same phone, different names",
  phone_matches_multiple_contacts: "Phone belongs to several people",
  no_usable_identifier: "No usable email or phone",
};

export default async function IdentityLab() {
  const [ov, exampleId] = await Promise.all([getIdentityOverview(), getUnificationExample()]);
  const example = exampleId ? await getContactDetail(exampleId) : null;
  const total = ov.bySource.reduce((s, x) => s + x.total, 0);
  const linked = ov.bySource.reduce((s, x) => s + x.linked, 0);
  const n = (pred: (r: (typeof ov.byMethod)[number]) => boolean) => ov.byMethod.filter(pred).reduce((s, r) => s + r.n, 0);
  const contacts = n((r) => r.match_method === "new_contact");
  const stats = {
    email: n((r) => r.match_method === "email_exact"),
    phone: n((r) => r.match_method === "phone_exact"),
    conflict: n((r) => r.match_method === "phone_conflict"),
    queued: n((r) => r.resolution_status === "pending_review"),
    unique: n((r) => r.match_method === "new_contact" && r.resolution_status !== "pending_review"),
    dupes: n((r) => r.match_method === "exact_duplicate"),
    unresolved: total - linked,
  };
  const passCount = (p: number) => p === 1 ? stats.email : p === 2 ? stats.phone : p === 3 ? stats.conflict : p === 4 ? stats.queued : stats.unique;

  return (
    <>
      <PageHeader eyebrow="Identity Lab" title="How fragments become one person"
        description="Three systems describe the same people in different ways. The identity engine runs five deterministic passes, strongest signal first, and records every decision in the link table so any merge can be explained — and reversed." />

      {/* flow */}
      <Panel>
        <div className="grid items-center gap-4 lg:grid-cols-[1fr_auto_220px_auto_1fr]">
          <div className="space-y-2">
            {ov.bySource.map((s) => (
              <div key={s.source_name} className="flex items-center justify-between rounded-lg border border-line bg-bg-2/60 px-3 py-2.5">
                <span className="flex items-center gap-2 text-sm"><Database className="h-4 w-4" style={{ color: DIVISION_COLOR[s.source_name as Division] }} />ORBIT {DIVISION_NAME[s.source_name as Division]}</span>
                <span className="tnum text-sm text-ink-2">{s.total} rows</span>
              </div>
            ))}
            <p className="px-1 text-[11px] text-ink-3">Academy: name, email, phone · Connect: name, phone, <b>no email</b> · Tools: email only</p>
          </div>
          <ArrowRight className="mx-auto hidden h-5 w-5 text-ink-3 lg:block" />
          <div className="rounded-xl border border-accent/40 bg-accent/[0.07] p-4 text-center">
            <Cpu className="mx-auto h-6 w-6 text-[#b9a5ff]" />
            <div className="mt-2 text-sm font-medium">Identity Engine</div>
            <div className="mt-1 text-[11px] text-ink-3">normalise → 5 passes → link table</div>
            <div className="tnum mt-3 text-2xl font-semibold">{fmtNum(total)}</div><div className="text-[11px] text-ink-3">raw source rows</div>
          </div>
          <ArrowRight className="mx-auto hidden h-5 w-5 text-ink-3 lg:block" />
          <div className="rounded-xl border border-ok/30 bg-ok/[0.05] p-4">
            <div className="flex items-center gap-2 text-sm"><Users className="h-4 w-4 text-ok" />Unified contacts</div>
            <div className="tnum mt-2 text-3xl font-semibold">{fmtNum(contacts)}</div>
            <div className="text-xs text-ink-3">one permanent ORBIT ID each</div>
            <div className="mt-3 text-[11px] leading-relaxed text-ink-2 tnum">{total} rows = {contacts} contacts + {linked - contacts} rows consolidated into them + {stats.unresolved} unattributable</div>
          </div>
        </div>
      </Panel>

      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        {[
          ["Raw records", total], ["Unique contacts", contacts], ["Exact email", stats.email], ["Exact phone", stats.phone],
          ["Conflicting email", stats.conflict], ["Ambiguous (review)", stats.queued], ["Unattributable", stats.unresolved], ["Exact duplicates", stats.dupes],
        ].map(([l, v]) => (
          <div key={l as string} className="rounded-xl border border-line bg-surface/70 px-3 py-3"><div className="text-[11px] text-ink-3">{l}</div><div className="tnum mt-1 text-xl font-semibold">{v}</div></div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.2fr_1fr]">
        <Panel padded={false} title="The identity rule" subtitle="Passes run in order; a row resolved by an earlier pass is never reconsidered">
          <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-sm">
            <thead className="border-b border-line-soft"><tr><Th>Pass</Th><Th>Rule</Th><Th>Confidence</Th><Th>Action</Th><Th right>Rows</Th></tr></thead>
            <tbody className="divide-y divide-line-soft">
              {PASSES.map((p) => (
                <tr key={p.pass}>
                  <Td><span className="flex h-6 w-6 items-center justify-center rounded-md bg-white/[0.05] text-xs font-medium">{p.pass}</span></Td>
                  <Td className="text-ink">{p.rule}</Td>
                  <Td><span className={cx("rounded px-1.5 py-0.5 text-xs", p.conf === "High" ? "bg-ok/10 text-ok" : p.conf === "Medium" ? "bg-warn/10 text-warn" : p.conf === "Low" ? "bg-bad/10 text-bad" : "text-ink-3")}>{p.conf}</span></Td>
                  <Td className="text-xs text-ink-2">{p.action}</Td>
                  <Td right className="text-ink">{passCount(p.pass)}</Td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <div className="space-y-1.5 border-t border-line-soft px-5 py-3 text-xs text-ink-2">
            <p><b className="text-ink">Normalisation first.</b> Emails trimmed + lowercased (Gmail dots and +tags kept: guessing a provider&apos;s rules risks false merges). Phones to E.164 within the documented synthetic range. Names compared without case, accents or double spaces; the original stays for display. Dates only in documented formats — <Code>04-03-2025</Code> is rejected as ambiguous, never guessed.</p>
            <p><b className="text-ink">What it refuses to do:</b> merge on a name, even with the same city; merge two people who share a family phone; attribute a row whose phone belongs to several people.</p>
          </div>
        </Panel>

        {example && (
          <Panel title="Live example: three sources, one ORBIT ID" subtitle="Selected from the database by query, not hard-coded"
            action={<Link href={`/contacts/${example.profile.contact_id}`} className="text-xs text-ink-3 hover:text-ink">Customer 360 →</Link>}>
            <div className="mb-3 flex items-center gap-2"><span className="font-semibold">{example.profile.display_name}</span><span className="font-mono text-xs text-ink-3">{shortId(example.profile.contact_id)}</span></div>
            <ul className="space-y-2">
              {example.links.slice(0, 7).map((l) => {
                const r = l.raw ?? {};
                const vals = [r.full_name ?? r.attendee_name, r.email ?? r.customer_email, r.phone ?? r.mobile].filter((v) => v != null && v !== "");
                return (
                  <li key={l.link_id} className="rounded-lg border border-line-soft bg-bg-2/50 px-3 py-2 text-xs">
                    <div className="flex items-center justify-between"><DivisionTag division={l.source_name} /><span className="font-mono text-ink-3">{l.source_row_id}</span></div>
                    <div className="mt-1 font-mono text-[11px] text-ink-2">{vals.map((v) => `"${v}"`).join("  ·  ")}</div>
                    <div className="mt-1 text-[11px] text-ink-3">pass {l.match_pass} · {l.match_method.replace("_", " ")} · {l.confidence}</div>
                  </li>
                );
              })}
              {example.links.length > 7 && <li className="text-center text-[11px] text-ink-3">+ {example.links.length - 7} more rows</li>}
            </ul>
          </Panel>
        )}
      </div>

      <Panel className="mt-4" padded={false} title={<span id="review">Ambiguous identity review queue · {ov.reviews.length}</span>}
        subtitle="Possible matches the engine refused to merge. Read-only in the public demo, so visitors cannot change the canonical dataset.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-line-soft"><tr><Th>Reason</Th><Th>Contact / source row</Th><Th>Possibly the same as</Th><Th>Evidence</Th><Th>Status</Th></tr></thead>
            <tbody className="divide-y divide-line-soft">
              {ov.reviews.map((r) => (
                <tr key={r.review_id} className="align-top">
                  <Td><span className="inline-flex items-center gap-1.5 text-xs text-warn"><AlertTriangle className="h-3.5 w-3.5" />{REASON[r.reason]}</span></Td>
                  <Td>{r.contact_id ? <Link className="text-ink hover:underline" href={`/contacts/${r.contact_id}`}>{r.contact_name ?? "Unnamed"}</Link> : <span className="text-ink-3">no contact created</span>}
                    <div className="font-mono text-[11px] text-ink-3">{r.source_name}:{r.source_row_id}</div></Td>
                  <Td>{r.candidate_contact_id ? <Link className="text-ink hover:underline" href={`/contacts/${r.candidate_contact_id}`}>{r.candidate_name ?? "Unnamed"}</Link> : <span className="text-ink-3">—</span>}</Td>
                  <Td className="max-w-[320px] font-mono text-[11px] text-ink-3">{Object.entries(r.evidence).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(" · ").slice(0, 180)}</Td>
                  <Td className="text-xs text-ink-2">{r.review_status}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel className="mt-4" padded={false} title={`Merge history · ${ov.merges.length}`} subtitle="Every merged ID is kept as an alias pointing to the survivor — open one to see it resolve">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-line-soft"><tr><Th>Surviving contact</Th><Th>Merged (alias) ID</Th><Th>Shared phone</Th><Th>Emails unified</Th><Th>Reason</Th></tr></thead>
            <tbody className="divide-y divide-line-soft">
              {ov.merges.map((m) => (
                <tr key={m.merge_id}>
                  <Td><Link href={`/contacts/${m.surviving_contact_id}`} className="text-ink hover:underline">{m.survivor_name}</Link><div className="font-mono text-[11px] text-ink-3">{shortId(m.surviving_contact_id)}</div></Td>
                  <Td><Link href={`/contacts/${m.merged_contact_id}`} className="inline-flex items-center gap-1 font-mono text-xs text-ink-2 hover:text-ink"><GitMerge className="h-3 w-3" />{shortId(m.merged_contact_id)}</Link></Td>
                  <Td className="font-mono text-xs text-ink-2">{String(m.evidence.shared_phone ?? "")}</Td>
                  <Td className="text-xs text-ink-2">{[...((m.evidence.surviving_emails as string[]) ?? []), ...((m.evidence.merged_emails as string[]) ?? [])].join(", ")}</Td>
                  <Td className="text-xs text-ink-3">{m.reason}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel className="mt-4" title="Resolution log by decision" subtitle="Rows in contact_source_link grouped by pass, rule and status">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {ov.byMethod.map((r) => (
            <div key={`${r.match_pass}-${r.match_method}-${r.resolution_status}`} className="rounded-lg border border-line-soft px-3 py-2">
              <div className="text-[11px] text-ink-3">pass {r.match_pass} · {r.resolution_status.replace("_", " ")}</div>
              <div className="flex items-baseline justify-between"><span className="text-sm text-ink-2">{r.match_method.replace("_", " ")}</span><span className="tnum text-lg font-semibold">{r.n}</span></div>
            </div>
          ))}
        </div>
      </Panel>
    </>
  );
}
