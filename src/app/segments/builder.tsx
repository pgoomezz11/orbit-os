"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Plus, Trash2, Download, Save, Lock, ShieldCheck, Loader2, Copy } from "lucide-react";
import { FIELD_DEFS, type Criteria, type FieldKey, type Rule } from "@/lib/segments/definitions";
import { deleteSegment, previewSegment, saveSegment, type PreviewResult } from "./actions";
import { cx } from "@/components/ui";

const OP_LABEL: Record<string, string> = { gte: "at least", lte: "at most", eq: "exactly", in: "is any of" };
const OPTION_LABEL: Record<string, string> = {
  prospect: "Prospect", first_time: "First-time", repeat: "Repeat", loyal: "Loyal", at_risk: "At risk", lapsed: "Lapsed",
  explorer: "Explorer", builder: "Builder", innovator: "Innovator", visionary: "Visionary", academy: "Academy", connect: "Connect", tools: "Tools",
};

export interface BuilderSegment { id: string | null; name: string; description: string; criteria: Criteria; isSystem: boolean }

export function SegmentBuilder({ initial, cities }: { initial: BuilderSegment; cities: string[] }) {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [criteria, setCriteria] = useState<Criteria>(initial.criteria);
  const [result, setResult] = useState<PreviewResult | null>(null);
  const [pending, start] = useTransition();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const dirty = JSON.stringify(criteria) !== JSON.stringify(initial.criteria) || name !== initial.name || description !== initial.description;

  useEffect(() => {
    const t = setTimeout(() => start(async () => setResult(await previewSegment(criteria))), 200);
    return () => clearTimeout(t);
  }, [criteria]);

  const options = (f: FieldKey): readonly string[] => (f === "city" ? cities : (FIELD_DEFS[f] as { options?: readonly string[] }).options ?? []);
  const setRule = (i: number, patch: Partial<Rule>) => setCriteria((c) => ({ ...c, rules: c.rules.map((r, j) => (j === i ? ({ ...r, ...patch } as Rule) : r)) }));
  const addRule = () => setCriteria((c) => ({ ...c, rules: [...c.rules, { field: "total_spend", op: "gte", value: 100 }] }));
  const changeField = (i: number, field: FieldKey) => {
    const def = FIELD_DEFS[field];
    setRule(i, def.kind === "set" ? { field, op: "in", value: [] } : { field, op: "gte", value: 0 });
  };
  const exportHref = useMemo(() => {
    const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(criteria)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    return `/api/segments/export?criteria=${b64}`;
  }, [criteria]);

  async function save(asNew: boolean) {
    setSaving(true);
    setMessage(null);
    const res = await saveSegment({ id: asNew || initial.isSystem ? undefined : initial.id ?? undefined, name: asNew && name === initial.name ? `${name} (copy)` : name, description, criteria });
    setSaving(false);
    if (res.ok && res.id) {
      setMessage({ ok: true, text: "Saved. The definition is stored as JSON — its audience is recalculated every time it is opened." });
      router.push(`/segments?open=${res.id}`);
      router.refresh();
    } else setMessage({ ok: false, text: res.error ?? "Could not save." });
  }
  async function remove() {
    if (!initial.id || initial.isSystem) return;
    const res = await deleteSegment(initial.id);
    if (res.ok) { router.push("/segments"); router.refresh(); } else setMessage({ ok: false, text: res.error ?? "Could not delete." });
  }
  const input = "h-9 rounded-lg border border-line bg-bg-2 px-2.5 text-sm text-ink outline-none focus:border-accent";

  return (
    <div className="grid gap-4 2xl:grid-cols-[1fr_360px]">
      <section className="rounded-xl border border-line bg-surface/70">
        <div className="border-b border-line-soft p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            {initial.isSystem && <span className="inline-flex items-center gap-1 rounded-md border border-line px-1.5 py-0.5 text-[11px] text-ink-3"><Lock className="h-3 w-3" />System segment · read-only</span>}
            {dirty && <span className="rounded-md bg-warn/10 px-1.5 py-0.5 text-[11px] text-warn">Unsaved changes</span>}
          </div>
          <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Segment name" maxLength={80}
            className="mt-2 w-full bg-transparent text-xl font-semibold tracking-tight outline-none placeholder:text-ink-3" placeholder="Segment name" />
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} aria-label="Description" maxLength={400} rows={2}
            className="mt-1 w-full resize-none bg-transparent text-sm text-ink-2 outline-none placeholder:text-ink-3" placeholder="What is this audience for?" />
        </div>

        <div className="p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-ink-2">Marketing channel</span>
            {(["email", "sms"] as const).map((ch) => (
              <button key={ch} onClick={() => setCriteria((c) => ({ ...c, channel: ch }))} aria-pressed={criteria.channel === ch}
                className={cx("rounded-lg border px-3 py-1 text-xs uppercase tracking-wide", criteria.channel === ch ? "border-accent bg-accent/15 text-ink" : "border-line text-ink-3 hover:text-ink-2")}>{ch}</button>
            ))}
          </div>

          <div className="mb-2 text-[11px] uppercase tracking-[0.12em] text-ink-3">Customers who match all of these rules</div>
          <div className="space-y-2">
            {criteria.rules.length === 0 && <div className="rounded-lg border border-dashed border-line px-3 py-4 text-center text-xs text-ink-3">No rules — every contact matches before consent is applied.</div>}
            {criteria.rules.map((r, i) => {
              const def = FIELD_DEFS[r.field];
              return (
                <div key={i} className="flex flex-wrap items-center gap-2 rounded-lg border border-line-soft bg-bg-2/60 p-2">
                  <span className="w-10 text-center text-[11px] uppercase text-ink-3">{i === 0 ? "where" : "and"}</span>
                  <select value={r.field} onChange={(e) => changeField(i, e.target.value as FieldKey)} className={input} aria-label="Field">
                    {(Object.keys(FIELD_DEFS) as FieldKey[]).map((f) => <option key={f} value={f}>{FIELD_DEFS[f].label}</option>)}
                  </select>
                  {def.kind === "number" ? (
                    <>
                      <select value={r.op} onChange={(e) => setRule(i, { op: e.target.value as Rule["op"] })} className={input} aria-label="Operator">
                        {(r.field === "top_spend_percent" ? ["lte"] : ["gte", "lte", "eq"]).map((o) => <option key={o} value={o}>{OP_LABEL[o]}</option>)}
                      </select>
                      <input type="number" min={0} value={typeof r.value === "number" ? r.value : 0} aria-label="Value"
                        onChange={(e) => setRule(i, { value: Math.max(0, Number(e.target.value) || 0) })} className={cx(input, "w-24 tnum")} />
                      <span className="text-xs text-ink-3">{def.unit}</span>
                    </>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {options(r.field).map((o) => {
                        const on = Array.isArray(r.value) && r.value.includes(o);
                        return (
                          <button key={o} aria-pressed={on} onClick={() => setRule(i, { value: on ? (r.value as string[]).filter((x) => x !== o) : [...(r.value as string[]), o] })}
                            className={cx("rounded-md border px-2 py-1 text-xs", on ? "border-accent/60 bg-accent/15 text-ink" : "border-line text-ink-3 hover:text-ink-2")}>{OPTION_LABEL[o] ?? o}</button>
                        );
                      })}
                    </div>
                  )}
                  <button onClick={() => setCriteria((c) => ({ ...c, rules: c.rules.filter((_, j) => j !== i) }))} className="ml-auto rounded-md p-1.5 text-ink-3 hover:bg-white/5 hover:text-bad" aria-label="Remove rule"><Trash2 className="h-4 w-4" /></button>
                </div>
              );
            })}
          </div>
          <button onClick={addRule} disabled={criteria.rules.length >= 12} className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-ink-2 hover:bg-white/5 hover:text-ink"><Plus className="h-4 w-4" />Add rule</button>

          <div className="mt-4 flex items-start gap-2 rounded-lg border border-ok/20 bg-ok/[0.04] px-3 py-2.5 text-xs leading-relaxed text-ink-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
            <span><b className="font-medium text-ink">Always applied on the server, cannot be switched off:</b> granted {criteria.channel} consent (unknown never counts) and a usable {criteria.channel === "email" ? "email address" : "phone number"}
              {criteria.suppression_scope ? ", and no active reactivation suppression" : ""}.</span>
          </div>

          <div className="mt-5 flex flex-wrap gap-2 border-t border-line-soft pt-4">
            {!initial.isSystem && initial.id && <button disabled={saving} onClick={() => save(false)} className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-[#7c4ee8] disabled:opacity-50"><Save className="h-4 w-4" />Save changes</button>}
            <button disabled={saving} onClick={() => save(true)} className={cx("inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium disabled:opacity-50",
              !initial.isSystem && initial.id ? "border border-line text-ink hover:bg-white/5" : "bg-accent text-white hover:bg-[#7c4ee8]")}>
              {initial.id ? <Copy className="h-4 w-4" /> : <Save className="h-4 w-4" />}{initial.id ? "Save as new segment" : "Save segment"}</button>
            <a href={exportHref} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-sm text-ink hover:bg-white/5" download><Download className="h-4 w-4" />Export CSV ({result?.eligible ?? "…"} rows)</a>
            {!initial.isSystem && initial.id && <button onClick={remove} className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm text-ink-3 hover:text-bad"><Trash2 className="h-4 w-4" />Delete</button>}
          </div>
          {message && <p className={cx("mt-3 text-xs", message.ok ? "text-ok" : "text-bad")} role="status">{message.text}</p>}
        </div>
      </section>

      <aside className="space-y-4">
        <section className="rounded-xl border border-line bg-surface/70 p-5" aria-live="polite">
          <div className="flex items-center justify-between text-xs text-ink-3">Eligible audience · live{pending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}</div>
          <div className="tnum mt-1 text-5xl font-semibold tracking-tight">{result ? result.eligible : "—"}</div>
          <div className="text-xs text-ink-3">contacts can receive this {criteria.channel} campaign</div>
          {result?.ok === false && <p className="mt-2 text-xs text-bad">{result.error}</p>}
          {result && (
            <dl className="mt-4 space-y-1.5 border-t border-line-soft pt-3 text-xs">
              <div className="flex justify-between"><dt className="text-ink-2">Match the rules</dt><dd className="tnum text-ink">{result.matched}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-3">− no granted {criteria.channel} consent</dt><dd className="tnum text-bad/90">{result.noConsent}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-3">− consent but no usable address</dt><dd className="tnum text-bad/90">{result.noAddress}</dd></div>
              {criteria.suppression_scope && <div className="flex justify-between"><dt className="text-ink-3">− suppressed</dt><dd className="tnum text-bad/90">{result.suppressed}</dd></div>}
              <div className="flex justify-between border-t border-line-soft pt-1.5 font-medium"><dt className="text-ink">Eligible</dt><dd className="tnum text-ok">{result.eligible}</dd></div>
            </dl>
          )}
        </section>
        <section className="rounded-xl border border-line bg-surface/70">
          <div className="border-b border-line-soft px-4 py-3 text-sm font-medium">Preview</div>
          {!result || result.preview.length === 0 ? <p className="px-4 py-6 text-center text-xs text-ink-3">Nobody is eligible with these rules.</p> : (
            <ul className="divide-y divide-line-soft">
              {result.preview.map((p) => (
                <li key={p.contact_id}><Link href={`/contacts/${p.contact_id}`} className="flex items-center justify-between gap-3 px-4 py-2 text-sm hover:bg-white/[0.02]">
                  <span className="truncate">{p.display_name ?? "Unnamed"}</span><span className="tnum shrink-0 text-xs text-ink-3">€{p.total_spend.toLocaleString("en-IE")} · {p.purchase_count}×</span>
                </Link></li>
              ))}
              {result.eligible > result.preview.length && <li className="px-4 py-2 text-center text-xs text-ink-3">+ {result.eligible - result.preview.length} more in the export</li>}
            </ul>
          )}
        </section>
        <p className="px-1 text-[11px] leading-relaxed text-ink-3">Export columns: ORBIT ID, display name and the {criteria.channel === "email" ? "email address" : "phone number"} — the minimum a campaign needs. Spend, lifecycle and consent history stay inside the CRM.</p>
      </aside>
    </div>
  );
}
