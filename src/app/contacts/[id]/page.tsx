import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Mail, Phone, MapPin, GraduationCap, Ticket, CreditCard, UserPlus, AlertTriangle, CheckCircle2, Ban, GitMerge, Link2 } from "lucide-react";
import { getAffinity, getConfig, getContactDetail, resolveContactId } from "@/lib/data";
import { recommendations, nextTier } from "@/lib/recommend";
import { Avatar, ConsentPill, DivisionTag, Hint, LifecycleBadge, Panel, TierBadge, TIER_STYLE, Code, cx } from "@/components/ui";
import { fmtDate, fmtDays, fmtEur, shortId } from "@/lib/format";
import { DIVISION_COLOR, DIVISION_NAME, TIER_LABEL, TIER_ORDER, type Division } from "@/lib/types";

export const dynamic = "force-dynamic";

const METHOD_TEXT: Record<string, string> = {
  email_exact: "Pass 1 · exact normalised email",
  phone_exact: "Pass 2 · no email, exact normalised phone",
  phone_conflict: "Pass 3 · same phone, different email — merged and flagged",
  new_contact: "First record of this person — created the contact",
  exact_duplicate: "Exact duplicate of another row — counted once",
};
const ICON: Record<string, typeof Ticket> = {
  course_purchase: GraduationCap, course_registration: UserPlus, event_attended: Ticket, event_no_show: Ticket, event_cancelled: Ticket,
  subscription_payment: CreditCard, billing_failed: CreditCard, data_error: AlertTriangle,
};
const TYPE_TEXT: Record<string, string> = {
  course_purchase: "Course purchase", course_registration: "Course registration", event_attended: "Event attended", event_no_show: "Ticket bought · no-show",
  event_cancelled: "Ticket cancelled", subscription_payment: "Subscription payment", billing_failed: "Billing attempt failed", data_error: "Row with invalid value",
};
const RAW_HIDE = new Set(["academy_record_id", "event_registration_id", "billing_record_id"]);

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: `Customer 360 · ${id.slice(0, 8)}` };
}

export default async function Customer360({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string }> }) {
  const { id } = await params;
  const { from } = await searchParams;
  const resolved = await resolveContactId(id);
  if (!resolved) notFound();
  if (resolved.mergedFrom) redirect(`/contacts/${resolved.id}?from=${resolved.mergedFrom}`);
  const [d, cfg, affinity] = await Promise.all([getContactDetail(resolved.id), getConfig(), getAffinity()]);
  if (!d) notFound();
  const p = d.profile;
  const lastPurchase = d.interactions.find((i) => i.is_purchase)?.product_name ?? null;
  const ac = affinity.find((a) => a.bought === "academy" && a.also_bought === "connect");
  const recs = recommendations(p, lastPurchase, cfg.reference_date, ac && ac.base_customers ? ac.both_customers / ac.base_customers : null);
  const nt = nextTier(p);
  const sources = new Set(d.links.map((l) => l.source_name));
  const tierIdx = p.loyalty_tier ? TIER_ORDER.indexOf(p.loyalty_tier) : -1;
  const progress = nt.at ? Math.min(100, (p.total_spend / nt.at) * 100) : p.loyalty_tier ? 100 : 0;
  const emails = d.identifiers.filter((i) => i.kind === "email");
  const phones = d.identifiers.filter((i) => i.kind === "phone");

  return (
    <>
      <Link href="/contacts" className="mb-4 inline-flex items-center gap-1.5 text-xs text-ink-3 hover:text-ink"><ArrowLeft className="h-3.5 w-3.5" />All customers</Link>
      {from && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-accent/30 bg-accent/[0.06] px-3 py-2 text-sm text-ink-2">
          <GitMerge className="mt-0.5 h-4 w-4 shrink-0 text-[#b9a5ff]" />
          <span>You opened the old ID <Code>{shortId(from)}</Code>. It was merged into this contact, and the old ID now points here (it was never deleted).</span>
        </div>
      )}

      {/* header */}
      <section className="rounded-xl border border-line bg-surface/70 p-5">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <Avatar name={p.display_name} id={p.contact_id} size={56} />
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-semibold tracking-tight">{p.display_name ?? "Unnamed contact"}</h1>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono text-ink-3" title={p.contact_id}>{shortId(p.contact_id)}</span>
                <LifecycleBadge stage={p.lifecycle_stage} /><TierBadge tier={p.loyalty_tier} />
                <span className="text-ink-3">·</span>
                <span className="text-ink-3">Acquired via</span><DivisionTag division={p.acquisition_source} />
              </div>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-ink-2">
                <span className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5 text-ink-3" />{p.email_norm ?? <span className="text-ink-3">no usable email</span>}{emails.length > 1 && <span className="text-xs text-ink-3">+{emails.length - 1} more</span>}</span>
                <span className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 text-ink-3" />{p.phone_norm ?? <span className="text-ink-3">no usable phone</span>}</span>
                <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-ink-3" />{p.city ?? "—"}</span>
              </div>
            </div>
          </div>
          <div className="flex shrink-0 flex-col gap-2 lg:items-end">
            <div className="flex gap-1.5"><ConsentPill channel="email" status={p.email_consent} reachable={p.email_reachable} /><ConsentPill channel="sms" status={p.sms_consent} reachable={p.sms_reachable} /></div>
            <div className="flex items-center gap-1.5 text-xs text-ink-3">
              Unified from {sources.size} source{sources.size === 1 ? "" : "s"}:
              {(["academy", "connect", "tools"] as Division[]).map((s) => (
                <span key={s} className={cx("rounded px-1.5 py-0.5", sources.has(s) ? "text-ink" : "text-ink-3 line-through opacity-50")} style={sources.has(s) ? { background: DIVISION_COLOR[s] + "33" } : undefined}>{DIVISION_NAME[s]}</span>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line-soft bg-line-soft sm:grid-cols-3 lg:grid-cols-6">
          {[
            ["Historical spend", fmtEur(p.total_spend), "Sum of completed purchases. Observed value, not a prediction."],
            ["Purchases", String(p.purchase_count), "Completed paid purchases across all divisions."],
            ["Avg order value", fmtEur(p.avg_order_value), "Historical spend ÷ completed purchases."],
            ["Last interaction", fmtDays(p.days_since_last_interaction), "Most recent meaningful interaction: purchase, registration or attended event. Failed billing does not count."],
            ["RFM", p.rfm_r ? `${p.rfm_r}·${p.rfm_f}·${p.rfm_m}` : "—", "Recency · Frequency · Monetary, each 1–5 with fixed thresholds (see About & Docs)."],
            ["Active subscriptions", String(p.active_subscriptions), "ORBIT Tools subscriptions whose latest successful bill is active."],
          ].map(([l, v, h]) => (
            <div key={l} className="bg-surface px-4 py-3">
              <div className="flex items-center gap-1 text-[11px] text-ink-3">{l}<Hint text={h} /></div>
              <div className="tnum mt-1 text-lg font-semibold">{v}</div>
            </div>
          ))}
        </div>
      </section>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-4">
          {/* timeline */}
          <Panel title="Interaction timeline" subtitle={`${d.interactions.length} interactions from ${sources.size} source systems, newest first`}>
            {d.interactions.length === 0 ? <p className="text-sm text-ink-3">No interactions with a valid date.</p> : (
              <ol className="relative ml-2 border-l border-line">
                {d.interactions.map((i) => {
                  const Icon = ICON[i.interaction_type] ?? Ticket;
                  const dim = !i.is_meaningful;
                  return (
                    <li key={i.interaction_id} className="relative mb-3 ml-5 last:mb-0">
                      <span className="absolute -left-[31px] top-1 flex h-5 w-5 items-center justify-center rounded-full border border-line bg-bg-2">
                        <Icon className="h-3 w-3" style={{ color: DIVISION_COLOR[i.division as Division] }} />
                      </span>
                      <div className={cx("flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5", dim && "opacity-60")}>
                        <div className="min-w-0 text-sm">
                          <span className="text-ink">{i.product_name ?? "—"}</span>
                          <span className="ml-2 text-xs text-ink-3">{TYPE_TEXT[i.interaction_type] ?? i.interaction_type}</span>
                        </div>
                        <div className="tnum text-sm text-ink">{i.is_purchase ? fmtEur(i.amount_eur) : <span className="text-xs text-ink-3">{i.interaction_type === "data_error" ? "excluded" : "no revenue"}</span>}</div>
                      </div>
                      <div className="mt-0.5 flex flex-wrap gap-x-3 text-[11px] text-ink-3">
                        <span>{fmtDate(i.occurred_at)}</span><DivisionTag division={i.division} muted /><span className="font-mono">{i.source_row_id}</span><span>status: {i.status}</span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </Panel>

          {/* source identity */}
          <Panel title="Source records resolved into this person" subtitle="The raw rows exactly as they arrived, and the rule that attached each one"
            action={<Link href="/identity" className="text-xs text-ink-3 hover:text-ink">Identity Lab →</Link>}>
            <div className="mb-3 rounded-lg bg-white/[0.03] px-3 py-2 text-xs leading-relaxed text-ink-2">
              <b className="font-medium text-ink">Why one person:</b>{" "}
              {[
                emails.length ? `shares the email ${emails.map((e) => e.value).join(" / ")}` : null,
                phones.length ? `shares the phone ${phones.map((x) => x.value).join(" / ")}` : null,
              ].filter(Boolean).join(" and ") || "single source record"}
              {d.aliases.length > 0 && <> · two email identities were merged because they share a phone and the same name.</>}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-xs">
                <thead><tr className="border-b border-line-soft text-left text-[10px] uppercase tracking-wider text-ink-3">
                  <th className="py-2 pr-3">Source</th><th className="py-2 pr-3">Original values</th><th className="py-2 pr-3">Rule</th><th className="py-2 pr-3">Confidence</th><th className="py-2">Status</th>
                </tr></thead>
                <tbody className="divide-y divide-line-soft">
                  {d.links.map((l) => (
                    <tr key={l.link_id} className="align-top">
                      <td className="py-2.5 pr-3"><DivisionTag division={l.source_name} /><div className="mt-0.5 font-mono text-[11px] text-ink-3">{l.source_row_id}</div></td>
                      <td className="max-w-[300px] py-2.5 pr-3">
                        <div className="flex flex-wrap gap-1">
                          {Object.entries(l.raw ?? {}).filter(([k, v]) => !RAW_HIDE.has(k) && ["full_name", "email", "phone", "attendee_name", "mobile", "customer_email", "city"].includes(k) && v !== null).map(([k, v]) => (
                            <span key={k} className="rounded bg-white/[0.04] px-1.5 py-0.5 font-mono text-[11px] text-ink-2" title={k}>
                              <span className="text-ink-3">{k}=</span>{String(v) === "" ? <i className="text-ink-3">empty</i> : `"${v}"`}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 text-ink-2">{METHOD_TEXT[l.match_method] ?? l.match_method}{l.match_pass === 4 && <div className="text-warn">Queued for review (same name + city as another contact)</div>}</td>
                      <td className="py-2.5 pr-3"><span className={cx("rounded px-1.5 py-0.5", l.confidence === "high" ? "bg-ok/10 text-ok" : l.confidence === "medium" ? "bg-warn/10 text-warn" : "bg-bad/10 text-bad")}>{l.confidence} · {l.match_score.toFixed(2)}</span></td>
                      <td className="py-2.5 text-ink-2">{l.resolution_status.replace("_", " ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {(d.aliases.length > 0 || d.reviews.length > 0) && (
              <div className="mt-4 space-y-2">
                {d.aliases.map((a) => (
                  <div key={a.merged_contact_id} className="flex items-start gap-2 rounded-lg border border-line-soft px-3 py-2 text-xs text-ink-2">
                    <GitMerge className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#b9a5ff]" />
                    <span>Alias <Link className="font-mono text-ink underline-offset-2 hover:underline" href={`/contacts/${a.merged_contact_id}`}>{shortId(a.merged_contact_id)}</Link> was merged into this contact — {a.reason.toLowerCase()} ({String((a.evidence.merged_emails as string[] | undefined)?.join(", ") ?? "")}).</span>
                  </div>
                ))}
                {d.reviews.map((r) => (
                  <div key={r.review_id} className="flex items-start gap-2 rounded-lg border border-warn/25 bg-warn/[0.04] px-3 py-2 text-xs text-ink-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" />
                    <span>Open review: possibly the same person as{" "}
                      <Link className="text-ink underline-offset-2 hover:underline" href={`/contacts/${r.contact_id === p.contact_id ? r.candidate_contact_id : r.contact_id}`}>{r.other_name ?? "another contact"}</Link>
                      {" "}({r.reason.replaceAll("_", " ")}). Not merged automatically.</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>

        <div className="min-w-0 space-y-4">
          {/* loyalty */}
          <Panel title="Loyalty progress" subtitle="Tier is based on historical spend and is separate from lifecycle">
            {p.loyalty_tier ? (
              <>
                <div className={cx("rounded-lg border p-3", TIER_STYLE[p.loyalty_tier].ring)}>
                  <div className={cx("text-xs uppercase tracking-[0.14em]", TIER_STYLE[p.loyalty_tier].text)}>ORBIT Loyalty Club</div>
                  <div className="mt-1 text-lg font-semibold">{TIER_LABEL[p.loyalty_tier]}</div>
                  <div className="tnum text-xs text-ink-3">{fmtEur(p.total_spend)} completed spend</div>
                </div>
                <div className="mt-3 flex gap-1">
                  {TIER_ORDER.map((t, i) => <div key={t} className="h-1.5 flex-1 rounded-full" style={{ background: i <= tierIdx ? TIER_STYLE[t].dot : "rgba(255,255,255,0.07)" }} title={TIER_LABEL[t]} />)}
                </div>
                <p className="mt-2 text-xs text-ink-2">
                  {nt.tier && nt.at ? <>{fmtEur(nt.at - p.total_spend)} to <b className="font-medium text-ink">{TIER_LABEL[nt.tier]}</b> ({Math.round(progress)}% of the way).</> : "Highest tier reached."}
                  {(p.lifecycle_stage === "lapsed" || p.lifecycle_stage === "at_risk") && <> The tier is kept even though the customer is currently {p.lifecycle_stage.replace("_", " ")}.</>}
                </p>
              </>
            ) : <p className="text-sm text-ink-3">Prospects hold no earned tier. A first purchase makes them an Explorer.</p>}
          </Panel>

          {/* recommendations */}
          <Panel title="Recommended next actions" subtitle="Rule-based, explained · not an AI model">
            {recs.length === 0 ? <p className="text-sm text-ink-3">No rule applies to this contact right now.</p> : (
              <ul className="space-y-2.5">
                {recs.map((r) => (
                  <li key={r.title} className={cx("rounded-lg border px-3 py-2.5", r.contactable ? "border-line" : "border-line-soft opacity-80")}>
                    <div className="flex items-start gap-2">
                      {r.contactable ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok" /> : <Ban className="mt-0.5 h-4 w-4 shrink-0 text-ink-3" />}
                      <div className="min-w-0">
                        <div className="text-sm text-ink">{r.title}</div>
                        <div className="mt-0.5 text-xs text-ink-3">{r.why}</div>
                        <div className={cx("mt-1.5 text-[11px]", r.contactable ? "text-ok" : "text-bad/90")}>
                          {r.contactable ? `Eligible by ${r.channel} · planning only, nothing is sent` : `Cannot be contacted: ${r.blocker}`}
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {/* consent */}
          <Panel title="Consent history" subtitle="Latest dated statement wins; on the same day a withdrawal beats a grant">
            {d.consents.length === 0 ? <p className="text-sm text-ink-3">No consent statement recorded — treated as not reachable.</p> : (
              <ul className="space-y-1.5 text-xs">
                {d.consents.map((c, i) => (
                  <li key={i} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2"><span className="w-10 uppercase text-ink-3">{c.channel}</span>
                      <span className={c.consent_status === "granted" ? "text-ok" : c.consent_status === "withdrawn" || c.consent_status === "denied" ? "text-bad" : "text-ink-3"}>{c.consent_status}</span></span>
                    <span className="text-ink-3">{fmtDate(c.consent_date)} · <span className="font-mono">{c.source_row_id}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Profile facts" subtitle="All computed from interactions">
            <dl className="grid grid-cols-2 gap-y-2 text-xs">
              {[
                ["First purchase", fmtDate(p.first_purchase_at)], ["Last purchase", fmtDate(p.last_purchase_at)],
                ["First seen", fmtDate(p.first_seen_at)], ["Tenure", p.tenure_days != null ? `${p.tenure_days} days` : "—"],
                ["Preferred division", p.preferred_division ? DIVISION_NAME[p.preferred_division] : "—"], ["Divisions used", String(p.divisions_used)],
                ["Known emails", String(emails.length)], ["Known phones", String(phones.length)],
              ].map(([k, v]) => (<div key={k} className="contents"><dt className="text-ink-3">{k}</dt><dd className="tnum text-right text-ink-2">{v}</dd></div>))}
            </dl>
            <div className="mt-3 flex items-center gap-1.5 border-t border-line-soft pt-3 text-[11px] text-ink-3"><Link2 className="h-3 w-3" /><span className="truncate font-mono">{p.contact_id}</span></div>
          </Panel>
        </div>
      </div>
    </>
  );
}
