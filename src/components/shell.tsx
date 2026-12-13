"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  LayoutDashboard, Users, Orbit, Crown, Filter, Route, Fingerprint, ShieldCheck, Info, PanelLeftClose, PanelLeftOpen, Search, Menu, X, CornerDownLeft,
} from "lucide-react";
import { cx } from "./ui";

export function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-label="ORBIT" role="img">
      <defs>
        <linearGradient id="orb-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#a78bfa" /><stop offset="1" stopColor="#38bdf8" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="5.2" fill="url(#orb-g)" />
      <ellipse cx="16" cy="16" rx="13" ry="6.2" fill="none" stroke="url(#orb-g)" strokeWidth="1.8" transform="rotate(-28 16 16)" />
      <circle cx="27.1" cy="10.2" r="2.1" fill="#f4f5fa" />
    </svg>
  );
}

const NAV: { group: string; items: { href: string; label: string; icon: typeof Users }[] }[] = [
  { group: "Workspace", items: [
    { href: "/", label: "Command Center", icon: LayoutDashboard },
    { href: "/contacts", label: "Customers", icon: Users },
    { href: "/universe", label: "Orbit Universe", icon: Orbit },
  ] },
  { group: "Customer growth", items: [
    { href: "/loyalty", label: "Loyalty Club", icon: Crown },
    { href: "/segments", label: "Segment Studio", icon: Filter },
    { href: "/journeys", label: "Journey Studio", icon: Route },
  ] },
  { group: "Data management", items: [
    { href: "/identity", label: "Identity Lab", icon: Fingerprint },
    { href: "/data-quality", label: "Data Quality", icon: ShieldCheck },
  ] },
  { group: "System", items: [{ href: "/about", label: "About & Docs", icon: Info }] },
];
const ALL_PAGES = NAV.flatMap((g) => g.items);

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(href + "/");
}

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => setMobileOpen(false), [path]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPaletteOpen((o) => !o); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const current = ALL_PAGES.find((p) => isActive(path, p.href));

  const sidebar = (
    <nav aria-label="Main" className="flex h-full flex-col">
      <div className={cx("flex h-14 items-center gap-2.5 border-b border-line-soft", collapsed ? "justify-center px-0" : "px-4")}>
        <Logo />
        {!collapsed && <div className="leading-tight"><div className="text-[13px] font-semibold tracking-[0.08em]">ORBIT OS</div><div className="text-[10px] text-ink-3">Build beyond limits.</div></div>}
      </div>
      <div className="flex-1 overflow-y-auto px-2 py-3">
        {NAV.map((g) => (
          <div key={g.group} className="mb-4">
            {!collapsed && <div className="mb-1 px-2.5 text-[10px] font-medium uppercase tracking-[0.14em] text-ink-3">{g.group}</div>}
            {g.items.map((it) => {
              const active = isActive(path, it.href);
              const Icon = it.icon;
              return (
                <Link key={it.href} href={it.href} title={collapsed ? it.label : undefined} aria-current={active ? "page" : undefined}
                  className={cx("relative mb-0.5 flex items-center gap-2.5 rounded-lg py-1.5 text-[13px] transition-colors",
                    collapsed ? "justify-center px-0" : "px-2.5",
                    active ? "bg-white/[0.06] text-ink" : "text-ink-2 hover:bg-white/[0.03] hover:text-ink")}>
                  {active && <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-full bg-accent" />}
                  <Icon className={cx("h-4 w-4 shrink-0", active ? "text-[#b9a5ff]" : "")} />
                  {!collapsed && it.label}
                </Link>
              );
            })}
          </div>
        ))}
      </div>
      <div className="hidden border-t border-line-soft p-2 lg:block">
        <button onClick={() => setCollapsed((c) => !c)} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-ink-3 hover:bg-white/[0.03] hover:text-ink-2"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
          {collapsed ? <PanelLeftOpen className="mx-auto h-4 w-4" /> : <><PanelLeftClose className="h-4 w-4" />Collapse</>}
        </button>
      </div>
    </nav>
  );

  return (
    <div className="flex min-h-screen">
      <aside className={cx("sticky top-0 hidden h-screen shrink-0 border-r border-line-soft bg-bg-2/80 transition-[width] duration-200 lg:block", collapsed ? "w-[60px]" : "w-[232px]")}>{sidebar}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <aside className="fade-in absolute left-0 top-0 h-full w-[260px] border-r border-line bg-bg-2">{sidebar}</aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-line-soft bg-bg/85 px-4 backdrop-blur sm:px-6">
          <button className="rounded-md p-1.5 text-ink-2 hover:bg-white/5 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu className="h-5 w-5" /></button>
          <div className="hidden min-w-0 items-center gap-1.5 text-sm sm:flex">
            <span className="text-ink-3">ORBIT OS</span><span className="text-ink-3">/</span>
            <span className="truncate text-ink">{current?.label ?? "Customer 360"}</span>
          </div>
          <button onClick={() => setPaletteOpen(true)}
            className="ml-auto flex w-full max-w-xs items-center gap-2 rounded-lg border border-line bg-surface/70 px-3 py-1.5 text-left text-sm text-ink-3 hover:border-[#363c50] sm:ml-6 sm:w-72"
            aria-label="Search customers and pages">
            <Search className="h-4 w-4" /><span className="flex-1 truncate">Search customers…</span>
            <kbd className="hidden rounded border border-line px-1.5 text-[10px] sm:inline">⌘K</kbd>
          </button>
          <span className="hidden items-center gap-1.5 rounded-full border border-ok/25 bg-ok/5 px-2.5 py-1 text-[11px] text-ok md:inline-flex" title="All data is synthetic. Nothing is ever sent to customers.">
            <span className="h-1.5 w-1.5 rounded-full bg-ok" />Demo workspace · synthetic data
          </span>
        </header>
        <main className="fade-in mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8" key={path}>{children}</main>
        <footer className="border-t border-line-soft px-6 py-4 text-[11px] text-ink-3">
          ORBIT OS — Every customer. Every connection. One universe. · University project · all customer data is fictional · no message is ever sent.
        </footer>
      </div>
      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
    </div>
  );
}

interface Hit { contact_id: string; display_name: string | null; email_norm: string | null; lifecycle_stage: string }

function CommandPalette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => inputRef.current?.focus(), []);
  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); return; }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal }).then((r) => r.json()).then((d) => setHits(d.results ?? [])).catch(() => {});
    }, 150);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q]);
  const pages = useMemo(() => ALL_PAGES.filter((p) => p.label.toLowerCase().includes(q.toLowerCase())), [q]);
  const items = [
    ...hits.map((h) => ({ key: h.contact_id, label: h.display_name ?? "Unnamed contact", sub: h.email_norm ?? h.lifecycle_stage, href: `/contacts/${h.contact_id}`, kind: "Customer" })),
    ...pages.map((p) => ({ key: p.href, label: p.label, sub: "", href: p.href, kind: "Page" })),
  ];
  useEffect(() => setSel(0), [q]);
  const go = (href: string) => { onClose(); router.push(href); };

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/60 px-4 pt-[12vh]" onClick={onClose}>
      <div role="dialog" aria-label="Command palette" className="fade-in w-full max-w-lg overflow-hidden rounded-xl border border-line bg-surface shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-line px-3">
          <Search className="h-4 w-4 text-ink-3" />
          <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, email, phone, ORBIT ID or page…"
            className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-3" aria-label="Search"
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, items.length - 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
              if (e.key === "Enter" && items[sel]) go(items[sel].href);
            }} />
          <button onClick={onClose} aria-label="Close" className="text-ink-3 hover:text-ink"><X className="h-4 w-4" /></button>
        </div>
        <ul className="max-h-80 overflow-y-auto p-1.5">
          {items.length === 0 && <li className="px-3 py-6 text-center text-xs text-ink-3">{q.length < 2 ? "Type at least two characters to search customers." : "No matches."}</li>}
          {items.map((it, i) => (
            <li key={it.key}>
              <button onMouseEnter={() => setSel(i)} onClick={() => go(it.href)}
                className={cx("flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm", i === sel ? "bg-white/[0.06]" : "")}>
                <span className="w-16 shrink-0 text-[10px] uppercase tracking-wider text-ink-3">{it.kind}</span>
                <span className="min-w-0 flex-1 truncate">{it.label}<span className="ml-2 text-xs text-ink-3">{it.sub}</span></span>
                {i === sel && <CornerDownLeft className="h-3.5 w-3.5 text-ink-3" />}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
