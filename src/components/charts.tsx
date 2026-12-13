"use client";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";
import { DIVISION_COLOR, DIVISION_NAME } from "@/lib/types";

const axis = { stroke: "#6b7387", fontSize: 11, tickLine: false, axisLine: false } as const;
const eur = (v: number) => `€${v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : v}`;
const monthLabel = (m: string) => {
  const [y, mo] = m.split("-");
  return `${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][Number(mo) - 1]} ${y.slice(2)}`;
};

type Row = { month: string; academy: number; connect: number; tools: number; new_contacts: number };

function TooltipBox({ active, payload, label, money }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string; money?: boolean }) {
  if (!active || !payload?.length) return null;
  const total = payload.reduce((s, p) => s + (p.value ?? 0), 0);
  return (
    <div className="rounded-lg border border-line bg-elevated px-3 py-2 text-xs shadow-xl">
      <div className="mb-1 font-medium text-ink">{label ? monthLabel(label) : ""}</div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center justify-between gap-6 text-ink-2">
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: p.color }} />{p.name}</span>
          <span className="tnum text-ink">{money ? `€${p.value.toLocaleString("en-IE")}` : p.value}</span>
        </div>
      ))}
      {payload.length > 1 && <div className="mt-1 flex justify-between border-t border-line pt-1 text-ink"><span>Total</span><span className="tnum">€{total.toLocaleString("en-IE")}</span></div>}
    </div>
  );
}

export function RevenueChart({ data }: { data: Row[] }) {
  if (!data.length) return <div className="flex h-64 items-center justify-center text-sm text-ink-3">No revenue in this period.</div>;
  return (
    <div className="h-64" role="img" aria-label="Monthly completed revenue by division">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 4, left: -12, bottom: 0 }} barCategoryGap="18%">
          <CartesianGrid vertical={false} stroke="#1e2331" />
          <XAxis dataKey="month" tickFormatter={monthLabel} {...axis} minTickGap={24} />
          <YAxis tickFormatter={eur} {...axis} width={48} />
          <Tooltip content={<TooltipBox money />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
          <Legend iconType="square" iconSize={8} wrapperStyle={{ fontSize: 11, color: "#9ba3b5", paddingTop: 6 }} />
          {(["academy", "connect", "tools"] as const).map((d, i) => (
            <Bar key={d} dataKey={d} name={DIVISION_NAME[d]} stackId="r" fill={DIVISION_COLOR[d]} stroke="#151925" strokeWidth={1}
              radius={i === 2 ? [3, 3, 0, 0] : 0} isAnimationActive animationDuration={500} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AcquisitionChart({ data }: { data: Row[] }) {
  if (!data.length) return <div className="flex h-48 items-center justify-center text-sm text-ink-3">No new contacts in this period.</div>;
  return (
    <div className="h-48" role="img" aria-label="New contacts per month">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
          <defs><linearGradient id="acq" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8b5cf6" stopOpacity={0.35} /><stop offset="1" stopColor="#8b5cf6" stopOpacity={0} /></linearGradient></defs>
          <CartesianGrid vertical={false} stroke="#1e2331" />
          <XAxis dataKey="month" tickFormatter={monthLabel} {...axis} minTickGap={24} />
          <YAxis allowDecimals={false} {...axis} width={40} />
          <Tooltip content={<TooltipBox />} cursor={{ stroke: "#363c50" }} />
          <Area type="monotone" dataKey="new_contacts" name="New contacts" stroke="#a78bfa" strokeWidth={2} fill="url(#acq)" dot={false} activeDot={{ r: 4 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
