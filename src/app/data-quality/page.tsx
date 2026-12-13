import fs from "node:fs";
import path from "node:path";
import { getIdentityOverview, getProfiles } from "@/lib/data";
import { Bar, DivisionTag, PageHeader, Panel, Td, Th } from "@/components/ui";
import { fmtNum, fmtPct } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Data Quality" };

const WHY: Record<string, string> = {
  usable_email: "Caps every email audience ORBIT will ever build.",
  valid_consent: "Caps it again — and legally this is the real ceiling.",
  duplicates_consolidated: "What the CRM bought on day one: rows that would otherwise be counted as extra customers.",
  unresolved_rows: "What we still cannot attribute with confidence, stated honestly.",
  stale_24m: "The stale base: contacts kept but not engaging.",
  unreachable: "Contacts we pay to store but cannot contact on any channel.",
};
const DEF: Record<string, string> = {
  usable_email: "Active contacts whose normalised email passed validation.",
  valid_consent: "Active contacts whose latest email or SMS statement is a grant. Unknown counts as no.",
  duplicates_consolidated: "Linked source rows that did not create a contact: email, phone and conflict matches plus exact duplicates.",
  unresolved_rows: "Rows with no link (no usable identifier, or phone shared by several people) + rows whose contact is pending review.",
  stale_24m: "Active contacts whose last meaningful interaction is 24+ months before the reference date (or never).",
  unreachable: "Active contacts without granted consent + usable address on both email and SMS.",
};

export default async function DataQualityPage() {
  const [ov, profiles] = await Promise.all([getIdentityOverview(), getProfiles()]);
  const sqlText = fs.readFileSync(path.join(process.cwd(), "supabase", "schema.sql"), "utf8");
  const dqSql = sqlText.slice(sqlText.indexOf("create view v_data_quality"), sqlText.indexOf("-- =", sqlText.indexOf("create view v_data_quality")));
  const pending = ov.byMethod.filter((r) => r.resolution_status === "pending_review").reduce((s, r) => s + r.n, 0);
  const totalRows = ov.bySource.reduce((s, x) => s + x.total, 0);
  const linked = ov.bySource.reduce((s, x) => s + x.linked, 0);
  const dupes = ov.byMethod.filter((r) => r.match_method === "exact_duplicate").reduce((s, r) => s + r.n, 0);
  const consentMatrix = ["granted", "denied", "withdrawn", "unknown"].map((s) => ({
    s, email: profiles.filter((p) => p.email_consent === s).length, sms: profiles.filter((p) => p.sms_consent === s).length,
  }));
  const confTotal = ov.confidence.reduce((s, c) => s + c.n, 0);
  const issueFields = ov.issues;

  return (
    <>
      <PageHeader eyebrow="Data Quality" title="Six numbers, each with its denominator"
        description="Calculated live from the database. Source-row metrics are divided by raw source rows; contact metrics by active contacts. The SQL is in the repository (and below)." />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {ov.dq.map((m) => (
          <section key={m.metric_key} className="rounded-xl border border-line bg-surface/70 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="text-sm text-ink">{m.metric_no}. {m.label}</div>
              <div className="tnum text-right text-2xl font-semibold">{fmtPct(m.numerator, m.denominator)}</div>
            </div>
            <div className="tnum mt-1 text-xs text-ink-2">{fmtNum(m.numerator)} of {fmtNum(m.denominator)} {m.denominator_label}</div>
            <div className="mt-3"><Bar value={m.numerator} max={m.denominator} color={["unresolved_rows", "stale_24m", "unreachable"].includes(m.metric_key) ? "var(--color-warn)" : "var(--color-accent)"} /></div>
            <p className="mt-3 text-xs text-ink-3"><b className="font-medium text-ink-2">Definition.</b> {DEF[m.metric_key]}</p>
            <p className="mt-1 text-xs text-ink-3"><b className="font-medium text-ink-2">Why it matters.</b> {WHY[m.metric_key]}</p>
            {m.metric_key === "duplicates_consolidated" && <p className="mt-2 rounded-md bg-white/[0.03] px-2 py-1.5 text-[11px] text-ink-2 tnum">of which {dupes} exact duplicate rows · {ov.merges.length} contact merges (pass 3) · the rest matched on email or phone</p>}
            {m.metric_key === "unresolved_rows" && <p className="mt-2 rounded-md bg-white/[0.03] px-2 py-1.5 text-[11px] text-ink-2 tnum">{totalRows - linked} rows with no contact · {pending} rows pending identity review</p>}
          </section>
        ))}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Panel padded={false} title="Quality by source" subtitle="Field findings written by the normalisation step">
          <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-sm">
            <thead className="border-b border-line-soft"><tr><Th>Source</Th><Th right>Rows</Th><Th right>Linked</Th><Th right>Duplicates</Th><Th right>Missing</Th><Th right>Invalid</Th><Th right>Ambiguous</Th></tr></thead>
            <tbody className="divide-y divide-line-soft">
              {ov.srcQuality.map((s) => (
                <tr key={s.source_name}><Td><DivisionTag division={s.source_name} /></Td><Td right>{s.total_rows}</Td><Td right>{fmtPct(s.linked_rows, s.total_rows, 0)}</Td>
                  <Td right>{s.duplicate_rows}</Td><Td right>{s.missing_values}</Td><Td right>{s.invalid_values}</Td><Td right>{s.ambiguous_values}</Td></tr>
              ))}
            </tbody>
          </table></div>
          <div className="border-t border-line-soft px-4 py-3">
            <div className="mb-2 text-[11px] uppercase tracking-wider text-ink-3">Findings by field</div>
            <div className="flex flex-wrap gap-1.5">
              {issueFields.map((i) => (
                <span key={i.source_name + i.field + i.issue} className="rounded-md border border-line-soft px-2 py-1 text-[11px] text-ink-2">
                  {i.source_name}.{i.field} <span className={i.issue === "missing" ? "text-ink-3" : "text-warn"}>{i.issue.replace("_", " ")}</span> <b className="tnum text-ink">{i.n}</b>
                </span>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-ink-3">Missing Tools names/phones and Connect emails are by design (those systems never collect them) and are not counted as findings.</p>
          </div>
        </Panel>

        <div className="min-w-0 space-y-4">
          <Panel padded={false} title="Consent coverage" subtitle="Effective status per channel, active contacts">
            <table className="w-full text-sm">
              <thead className="border-b border-line-soft"><tr><Th>Status</Th><Th right>Email</Th><Th right>SMS</Th></tr></thead>
              <tbody className="divide-y divide-line-soft">
                {consentMatrix.map((c) => (<tr key={c.s}><Td className="capitalize text-ink-2">{c.s}</Td><Td right>{c.email} <span className="text-ink-3">({fmtPct(c.email, profiles.length, 0)})</span></Td><Td right>{c.sms} <span className="text-ink-3">({fmtPct(c.sms, profiles.length, 0)})</span></Td></tr>))}
              </tbody>
            </table>
          </Panel>
          <Panel title="Resolution confidence" subtitle="All linked source rows">
            <div className="space-y-2.5">
              {["high", "medium", "low"].map((c) => {
                const v = ov.confidence.find((x) => x.confidence === c)?.n ?? 0;
                return (<div key={c} className="grid grid-cols-[64px_1fr_80px] items-center gap-3 text-sm"><span className="capitalize text-ink-2">{c}</span>
                  <Bar value={v} max={confTotal} color={c === "high" ? "var(--color-ok)" : c === "medium" ? "var(--color-warn)" : "var(--color-bad)"} /><span className="tnum text-right">{v} <span className="text-ink-3">{fmtPct(v, confTotal, 0)}</span></span></div>);
              })}
            </div>
          </Panel>
        </div>
      </div>

      <Panel className="mt-4" title="The SQL behind the six numbers" subtitle="supabase/schema.sql · view v_data_quality">
        <details><summary className="cursor-pointer text-xs text-ink-2 hover:text-ink">Show SQL</summary>
          <pre className="mt-3 max-h-96 overflow-auto rounded-lg bg-bg-2 p-3 font-mono text-[11px] leading-relaxed text-ink-2">{dqSql.trim()}</pre>
        </details>
        <p className="mt-3 text-xs text-ink-3">No single &quot;overall quality score&quot; is shown: averaging these six would hide which one needs action.</p>
      </Panel>
    </>
  );
}
