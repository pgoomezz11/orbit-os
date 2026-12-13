import Link from "next/link";
import { GraduationCap, Users2, Wrench, ShieldCheck, Database, GitBranch } from "lucide-react";
import { getConfig } from "@/lib/data";
import { PRODUCTS } from "@/lib/catalog";
import { SYSTEM_SEGMENTS } from "@/lib/segments/definitions";
import { Logo } from "@/components/shell";
import { Code, PageHeader, Panel } from "@/components/ui";
import { fmtDate, fmtEur } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "About & Docs" };

const TABLES: [string, string][] = [
  ["contact", "One row per person (customer or prospect). contact_id is a UUID minted by ORBIT OS. Merged rows stay, pointing to the survivor via merged_into_contact_id."],
  ["contact_identifier", "Every email/phone known for a person. An email belongs to one person; a phone may be shared (families)."],
  ["source_academy · source_connect · source_tools", "Raw rows exactly as they arrived, all text. Never updated."],
  ["contact_source_link", "The decision log: which source row became which person, by which pass, method, score and confidence. One row per source row at most."],
  ["interaction", "Everything that happened, one row per source event, with is_purchase / is_meaningful flags. Unique per source row — re-imports cannot double revenue."],
  ["consent", "Every permission statement per person, channel and source row. Effective state computed in v_contact_consent."],
  ["identity_review · merge_audit", "Ambiguous matches that were not merged, and the history of every merge."],
  ["segment · journey", "Definitions as JSON. No member lists are ever stored."],
  ["product · crm_config · suppression · data_issue", "Catalogue, thresholds and reference date, reactivation suppressions, field-level quality findings."],
];

export default async function AboutPage() {
  const cfg = await getConfig();
  return (
    <>
      <PageHeader eyebrow="About ORBIT & project documentation" title="Build beyond limits."
        description="ORBIT is a fictional Spanish company that helps ambitious people learn technology, build businesses and grow their network. ORBIT OS is its internal CRM: the single source of truth for every customer." />

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Panel title="The business">
          <div className="space-y-3 text-sm leading-relaxed text-ink-2">
            <p><b className="text-ink">Mission.</b> Accompany customers through their entrepreneurial journey, combining education, technology, community and professional development in one ecosystem. Initially focused on individual customers in Spain: students, young founders, freelancers, digital professionals and AI enthusiasts.</p>
            <p><b className="text-ink">Why a CRM.</b> The same person buys a course online with an email, attends an event registered only with a phone number, and subscribes to a tool with another email. Three systems, three partial pictures. Without one identity ORBIT double-counts customers, misses cross-selling, mis-measures value and risks emailing people who withdrew consent. ORBIT OS unifies them under one permanent ID, enforces consent, and turns the result into audiences ORBIT can act on.</p>
            <p><b className="text-ink">Business model.</b> One-off course purchases, event tickets and monthly tool subscriptions. Prices are fictional assumptions stored in the <Code>product</Code> table.</p>
          </div>
        </Panel>
        <Panel title="Three active divisions">
          {([["academy", GraduationCap, "ORBIT Academy", "Education and training"], ["connect", Users2, "ORBIT Connect", "Networking and events"], ["tools", Wrench, "ORBIT Tools", "Digital tools and subscriptions"]] as const).map(([d, Icon, n, t]) => (
            <div key={d} className="mb-3 last:mb-0">
              <div className="flex items-center gap-2 text-sm font-medium"><Icon className="h-4 w-4" style={{ color: `var(--color-${d})` }} />{n} <span className="font-normal text-ink-3">· {t}</span></div>
              <div className="mt-1 flex flex-wrap gap-1">{PRODUCTS.filter((p) => p.division === d).map((p) => <span key={p.id} className="rounded bg-white/[0.04] px-1.5 py-0.5 text-[11px] text-ink-2">{p.name} {fmtEur(p.price)}{p.billing === "monthly" ? "/mo" : ""}</span>)}</div>
            </div>
          ))}
          <p className="mt-3 text-[11px] text-ink-3">ORBIT Spaces and ORBIT Advisory are roadmap ideas and deliberately not in the data model.</p>
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title={<span className="flex items-center gap-2"><Database className="h-4 w-4" />Data model</span>} subtitle="Full one-page version: docs/DATA_MODEL.md">
          <ul className="space-y-2 text-xs">
            {TABLES.map(([t, d]) => <li key={t}><Code>{t}</Code><div className="mt-0.5 text-ink-2">{d}</div></li>)}
          </ul>
          <p className="mt-3 text-xs text-ink-3">Sources never point at a contact directly: they are joined only through the link table, because the join is a decision and decisions get recorded.</p>
        </Panel>
        <div className="space-y-4">
          <Panel title={<span className="flex items-center gap-2"><GitBranch className="h-4 w-4" />Identity resolution in five lines</span>}>
            <ol className="list-decimal space-y-1 pl-4 text-sm text-ink-2">
              <li>Same normalised email → same person (high, automatic).</li>
              <li>No email, same normalised phone → same person (high, automatic).</li>
              <li>Same phone, different emails, same name → merge, flag, audit (medium). Different names → review.</li>
              <li>Same name and city, nothing shared → review queue, never merged (low).</li>
              <li>Nothing matched → new contact, counted.</li>
            </ol>
            <Link href="/identity" className="mt-3 inline-block text-xs text-ink-3 hover:text-ink">See it run on the data → Identity Lab</Link>
          </Panel>
          <Panel title="Derived attributes & rules">
            <ul className="space-y-1.5 text-xs text-ink-2">
              <li><b className="text-ink">Reference date:</b> {fmtDate(cfg.reference_date)} — every recency figure uses it, so results are reproducible.</li>
              <li><b className="text-ink">Meaningful interaction:</b> completed purchase, course registration, attended event. Not: failed billing, cancelled tickets, invalid rows.</li>
              <li><b className="text-ink">Lifecycle (precedence top-down):</b> Prospect (0 purchases) → Lapsed (no meaningful interaction for {cfg.lapsed_months} months) → At risk ({cfg.at_risk_days}+ days) → Loyal ({cfg.loyal_min_purchases}+ purchases over {cfg.loyal_min_span_days}+ days) → Repeat (2+) → First-time.</li>
              <li><b className="text-ink">Loyalty:</b> Explorer (any purchase) · Builder {fmtEur(cfg.tier_builder)} · Innovator {fmtEur(cfg.tier_innovator)} · Visionary {fmtEur(cfg.tier_visionary)} completed spend. Separate from lifecycle.</li>
              <li><b className="text-ink">RFM (1–5 each):</b> R by days since last meaningful interaction (≤30, ≤90, ≤180, ≤365, older) · F by purchases (1, 2, 3–4, 5–7, 8+) · M by spend (&lt;€100, €100, €250, €750, €1,500+).</li>
              <li><b className="text-ink">Consent:</b> latest dated statement per channel wins; same day, withdrawal beats grant; unknown is never granted. Enforced on the server in every audience and export.</li>
              <li><b className="text-ink">Top 10%:</b> fewer than 10% of paying customers spent strictly more; ties at the boundary are all included.</li>
            </ul>
          </Panel>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Activation segments" subtitle="Full plan: docs/ACTIVATION_PLAN.md">
          <ul className="space-y-2 text-xs">{SYSTEM_SEGMENTS.map((s) => <li key={s.slug}><Link className="text-ink hover:underline" href={`/segments?open=${s.slug}`}>{s.name}</Link><div className="text-ink-2">{s.description}</div></li>)}</ul>
        </Panel>
        <Panel title={<span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" />Governance, security & architecture</span>}>
          <ul className="space-y-1.5 text-xs text-ink-2">
            <li><b className="text-ink">Synthetic data only.</b> Fictional names; emails on reserved example.com/.org/.net domains; phones in the Ofcom drama range +44 7700 900xxx, reserved for fiction. No real person anywhere.</li>
            <li><b className="text-ink">No logins, safe writes.</b> The site reads Postgres through server-side code with a secret connection string. Visitors can only create, edit and delete their own segment definitions; customer data, system segments and the review queue are read-only. Row Level Security is on with no public policies.</li>
            <li><b className="text-ink">Nothing is sent.</b> No email, SMS, payment or external AI API. Recommendations are explicit rules.</li>
            <li><b className="text-ink">Stack.</b> Next.js (App Router, TypeScript strict), Tailwind CSS, Supabase Postgres, Recharts, Vitest. Deployed on Vercel; code on GitHub.</li>
          </ul>
          <div className="mt-4 flex items-center gap-2 border-t border-line-soft pt-3 text-xs text-ink-3"><Logo size={20} />ORBIT OS · Every customer. Every connection. One universe.</div>
        </Panel>
      </div>
    </>
  );
}
