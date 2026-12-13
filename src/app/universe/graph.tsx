"use client";
import Link from "next/link";
import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { ZoomIn, ZoomOut, Maximize2, X, Search } from "lucide-react";
import { cx } from "@/components/ui";
import { DIVISION_COLOR, DIVISION_NAME, LIFECYCLE_LABEL, TIER_LABEL, type Division, type Lifecycle, type Tier } from "@/lib/types";

export interface UNode {
  id: string; name: string | null; spend: number; purchases: number; lifecycle: Lifecycle; tier: Tier | null;
  used: Division[]; bought: Division[]; reachable: boolean; days: number | null;
}
type Focus = "value" | "multi" | "crosssell" | "all";
const FOCUS: Record<Focus, string> = { value: "High value", multi: "Multi-division", crosssell: "Cross-sell opportunities", all: "Everyone" };
const TIER_COLOR: Record<string, string> = { explorer: "#8590a8", builder: "#818cf8", innovator: "#a78bfa", visionary: "#e9c46a", none: "#4b5266" };
const DIV_POS: Record<Division, [number, number]> = { academy: [0, -300], connect: [260, 150], tools: [-260, 150] };
const CAP = 140;

function hash(s: string) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; }

export function UniverseGraph({ nodes }: { nodes: UNode[] }) {
  const [focus, setFocus] = useState<Focus>("value");
  const [lifecycle, setLifecycle] = useState<string>("");
  const [tier, setTier] = useState<string>("");
  const [division, setDivision] = useState<string>("");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<UNode | null>(null);
  const [view, setView] = useState({ x: -500, y: -470, w: 1000, h: 900 });
  const drag = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const matching = useMemo(() => {
    let list = nodes.filter((n) => n.used.length > 0);
    if (focus === "value") list = list.filter((n) => n.spend > 0).sort((a, b) => b.spend - a.spend).slice(0, 50);
    if (focus === "multi") list = list.filter((n) => n.used.length >= 2);
    if (focus === "crosssell") list = list.filter((n) => n.bought.includes("academy") && !n.bought.includes("connect"));
    if (lifecycle) list = list.filter((n) => n.lifecycle === lifecycle);
    if (tier) list = list.filter((n) => (tier === "none" ? !n.tier : n.tier === tier));
    if (division) list = list.filter((n) => n.used.includes(division as Division));
    if (q.trim()) list = list.filter((n) => (n.name ?? "").toLowerCase().includes(q.trim().toLowerCase()));
    return list;
  }, [nodes, focus, lifecycle, tier, division, q]);
  const visible = useMemo(() => [...matching].sort((a, b) => b.spend - a.spend).slice(0, CAP), [matching]);
  const maxSpend = Math.max(...nodes.map((n) => n.spend), 1);

  const placed = useMemo(() => {
    const pts = visible.map((n) => {
      const h = hash(n.id);
      const ang = ((h % 3600) / 3600) * Math.PI * 2;
      const r = 4 + Math.sqrt(n.spend / maxSpend) * 14;
      let x: number, y: number;
      if (n.used.length === 1) {
        const [dx, dy] = DIV_POS[n.used[0]];
        const dist = 70 + ((h >> 8) % 110);
        x = dx + Math.cos(ang) * dist; y = dy + Math.sin(ang) * dist;
      } else {
        const cx = n.used.reduce((s, d) => s + DIV_POS[d][0], 0) / n.used.length;
        const cy = n.used.reduce((s, d) => s + DIV_POS[d][1], 0) / n.used.length;
        const jitter = n.used.length === 3 ? 70 + ((h >> 8) % 60) : 20 + ((h >> 8) % 55);
        x = cx * (n.used.length === 3 ? 0 : 1) + Math.cos(ang) * jitter; y = cy * (n.used.length === 3 ? 0 : 1) + Math.sin(ang) * jitter;
      }
      return { n, x, y, r };
    });
    for (let it = 0; it < 40; it++) {
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i], b = pts[j];
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, min = a.r + b.r + 3;
        if (d < min) { const push = (min - d) / 2; a.x -= (dx / d) * push; a.y -= (dy / d) * push; b.x += (dx / d) * push; b.y += (dy / d) * push; }
      }
      for (const p of pts) for (const [dx, dy, core] of [...Object.values(DIV_POS).map(([a, b]) => [a, b, 0]), [0, 0, 1]]) {
        const d = Math.hypot(p.x - dx, p.y - dy); const min = (core ? 48 : 40) + p.r;
        if (d < min) { p.x = dx + ((p.x - dx) / (d || 1)) * min; p.y = dy + ((p.y - dy) / (d || 1)) * min; }
      }
    }
    return pts;
  }, [visible, maxSpend]);

  const labelled = useMemo(() => new Set(placed.slice(0, 12).map((p) => p.n.id)), [placed]);
  const zoom = (f: number) => setView((v) => ({ x: v.x + (v.w * (1 - f)) / 2, y: v.y + (v.h * (1 - f)) / 2, w: v.w * f, h: v.h * f }));
  const onDown = (e: RPointerEvent) => { (e.target as Element).setPointerCapture?.(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }; };
  const onMove = (e: RPointerEvent) => {
    if (!drag.current || !svgRef.current) return;
    const scale = view.w / svgRef.current.clientWidth;
    setView((v) => ({ ...v, x: drag.current!.vx - (e.clientX - drag.current!.x) * scale, y: drag.current!.vy - (e.clientY - drag.current!.y) * scale }));
  };
  const sel = "h-8 rounded-lg border border-line bg-bg-2 px-2 text-xs text-ink-2 outline-none";
  const inactive = (n: UNode) => n.lifecycle === "lapsed" || n.lifecycle === "at_risk";

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface/70">
      <div className="flex flex-wrap items-center gap-2 border-b border-line-soft p-3">
        <div className="flex flex-wrap rounded-lg border border-line bg-bg-2 p-0.5" role="group" aria-label="Focus">
          {(Object.keys(FOCUS) as Focus[]).map((f) => (
            <button key={f} onClick={() => setFocus(f)} aria-pressed={focus === f} className={cx("rounded-md px-2.5 py-1 text-xs", focus === f ? "bg-white/[0.08] text-ink" : "text-ink-3 hover:text-ink-2")}>{FOCUS[f]}</button>
          ))}
        </div>
        <select value={lifecycle} onChange={(e) => setLifecycle(e.target.value)} className={sel} aria-label="Lifecycle"><option value="">Any lifecycle</option>{Object.entries(LIFECYCLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select value={tier} onChange={(e) => setTier(e.target.value)} className={sel} aria-label="Tier"><option value="">Any tier</option>{Object.entries(TIER_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}<option value="none">No tier</option></select>
        <select value={division} onChange={(e) => setDivision(e.target.value)} className={sel} aria-label="Division"><option value="">Any division</option>{Object.entries(DIVISION_NAME).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <label className="flex items-center gap-1.5 rounded-lg border border-line bg-bg-2 px-2"><Search className="h-3.5 w-3.5 text-ink-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find customer" aria-label="Find customer" className="h-8 w-32 bg-transparent text-xs outline-none placeholder:text-ink-3" /></label>
        <span className="tnum ml-auto text-xs text-ink-3">{placed.length} visible · {nodes.length - placed.length} hidden{matching.length > CAP && ` (showing top ${CAP} of ${matching.length} by spend)`}</span>
      </div>
      <div className="relative">
        <svg ref={svgRef} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} className="h-[560px] w-full cursor-grab touch-none select-none active:cursor-grabbing sm:h-[640px]"
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => (drag.current = null)} onPointerLeave={() => (drag.current = null)}
          onWheel={(e) => zoom(e.deltaY > 0 ? 1.1 : 0.9)} role="img" aria-label="Relationship graph of customers and ORBIT divisions">
          <defs><radialGradient id="core"><stop offset="0" stopColor="#a78bfa" /><stop offset="1" stopColor="#6366f1" /></radialGradient></defs>
          {[150, 300, 430].map((r) => <circle key={r} r={r} fill="none" stroke="#1e2331" strokeDasharray="2 6" />)}
          {Object.entries(DIV_POS).map(([d, [x, y]]) => <line key={d} x1={0} y1={0} x2={x} y2={y} stroke={DIVISION_COLOR[d as Division]} strokeOpacity={0.35} strokeWidth={1.5} />)}
          {placed.map(({ n, x, y }) => n.used.map((d) => (
            <line key={n.id + d} x1={x} y1={y} x2={DIV_POS[d][0]} y2={DIV_POS[d][1]} stroke={DIVISION_COLOR[d]}
              strokeOpacity={selected ? (selected.id === n.id ? 0.9 : 0.05) : 0.16} strokeWidth={selected?.id === n.id ? 1.6 : 0.8} />
          )))}
          <circle r={30} fill="url(#core)" /><text y={4} textAnchor="middle" fontSize={11} fontWeight={600} fill="#fff" letterSpacing="1.5">ORBIT</text>
          {Object.entries(DIV_POS).map(([d, [x, y]]) => (
            <g key={d} transform={`translate(${x} ${y})`}>
              <circle r={30} fill="#151925" stroke={DIVISION_COLOR[d as Division]} strokeWidth={2} />
              <text y={4} textAnchor="middle" fontSize={11} fontWeight={600} fill="#f4f5fa">{DIVISION_NAME[d as Division]}</text>
            </g>
          ))}
          {placed.map(({ n, x, y, r }) => (
            <g key={n.id} transform={`translate(${x} ${y})`} className="cursor-pointer" onClick={(e) => { e.stopPropagation(); setSelected(n); }}
              onPointerDown={(e) => e.stopPropagation()} tabIndex={0} role="button" aria-label={`${n.name ?? "Unnamed"}, €${n.spend}`}
              onKeyDown={(e) => e.key === "Enter" && setSelected(n)} opacity={selected && selected.id !== n.id ? 0.35 : 1}>
              <circle r={r} fill={TIER_COLOR[n.tier ?? "none"]} fillOpacity={inactive(n) ? 0.25 : 0.9} stroke={inactive(n) ? TIER_COLOR[n.tier ?? "none"] : "#151925"}
                strokeWidth={selected?.id === n.id ? 3 : 1.5} strokeDasharray={inactive(n) ? "2 2" : undefined} />
              {labelled.has(n.id) && <text y={r + 11} textAnchor="middle" fontSize={9} fill="#9ba3b5">{(n.name ?? "").split(" ")[0]}</text>}
            </g>
          ))}
        </svg>
        <div className="absolute bottom-3 left-3 flex flex-col gap-1">
          {[[ZoomIn, () => zoom(0.8), "Zoom in"], [ZoomOut, () => zoom(1.25), "Zoom out"], [Maximize2, () => setView({ x: -500, y: -470, w: 1000, h: 900 }), "Reset view"]].map(([I, fn, l]) => {
            const Icon = I as typeof ZoomIn;
            return <button key={l as string} onClick={fn as () => void} aria-label={l as string} className="rounded-md border border-line bg-surface p-1.5 text-ink-2 hover:text-ink"><Icon className="h-4 w-4" /></button>;
          })}
        </div>
        <div className="absolute bottom-3 right-3 rounded-lg border border-line bg-surface/90 px-3 py-2 text-[11px] text-ink-2">
          <div className="mb-1 font-medium text-ink">Legend</div>
          <div className="flex flex-wrap gap-x-3 gap-y-1">{Object.entries(TIER_COLOR).map(([t, c]) => <span key={t} className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: c }} />{t === "none" ? "Prospect" : TIER_LABEL[t as Tier]}</span>)}</div>
          <div className="mt-1 text-ink-3">Size = historical spend · dashed = at risk / lapsed · line = recorded interaction with a division</div>
        </div>
        {selected && (
          <div className="fade-in absolute right-3 top-3 w-72 rounded-xl border border-line bg-elevated p-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div><div className="font-medium">{selected.name ?? "Unnamed"}</div><div className="text-xs text-ink-3">{LIFECYCLE_LABEL[selected.lifecycle]} · {selected.tier ? TIER_LABEL[selected.tier] : "no tier"}</div></div>
              <button onClick={() => setSelected(null)} aria-label="Close" className="text-ink-3 hover:text-ink"><X className="h-4 w-4" /></button>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-y-1 text-xs">
              <dt className="text-ink-3">Spend</dt><dd className="tnum text-right">€{selected.spend.toLocaleString("en-IE")}</dd>
              <dt className="text-ink-3">Purchases</dt><dd className="tnum text-right">{selected.purchases}</dd>
              <dt className="text-ink-3">Divisions used</dt><dd className="text-right">{selected.used.map((d) => DIVISION_NAME[d]).join(", ")}</dd>
              <dt className="text-ink-3">Email reachable</dt><dd className="text-right">{selected.reachable ? "yes" : "no"}</dd>
            </dl>
            {selected.bought.includes("academy") && !selected.bought.includes("connect") && <p className="mt-2 text-[11px] text-ink-2">Cross-sell candidate: Academy buyer, never at a Connect event.</p>}
            <Link href={`/contacts/${selected.id}`} className="mt-3 block rounded-lg bg-accent px-3 py-1.5 text-center text-sm font-medium text-white hover:bg-[#7c4ee8]">Open Customer 360</Link>
          </div>
        )}
      </div>
    </div>
  );
}
