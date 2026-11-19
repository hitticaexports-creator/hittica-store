"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoney } from "@/lib/currency";

/* Chart tokens — CSS variables, so the charts follow the palette. */
const C = {
  line: "var(--cognac)",
  bar: "var(--ink)",
  grid: "var(--hairline)",
  axis: "var(--taupe)",
  surface: "var(--canvas)",
};

const usdCompact = (cents: number) => {
  const v = cents / 100;
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (v >= 10_000) return `$${Math.round(v / 1000)}K`;
  if (v >= 1000) return `$${(v / 1000).toFixed(1).replace(/\.0$/, "")}K`;
  return `$${Math.round(v)}`;
};

const dayFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const fullDayFmt = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const parseDay = (d: string) => new Date(`${d}T00:00:00Z`);

type TipProps<T> = { active?: boolean; payload?: ReadonlyArray<{ payload?: T }> };

function TooltipCard({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <div className="min-w-[160px] border border-hairline bg-cream px-4 py-3 shadow-studio">
      <p className="font-display text-[9px] uppercase tracking-[0.3em] text-taupe">{title}</p>
      <dl className="mt-2 space-y-1">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-6 text-sm">
            <dt className="text-taupe">{k}</dt>
            <dd className="tabular-nums text-ink">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex border border-hairline" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`px-3 py-1.5 font-display text-[9px] uppercase tracking-[0.26em] transition-colors ${
            o.value === value ? "bg-ink text-canvas" : "text-taupe hover:text-ink"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const VIEW_OPTIONS = [
  { value: "chart" as const, label: "Chart" },
  { value: "table" as const, label: "Table" },
];

type TrendPoint = { date: string; usd: number; orders: number; weekly?: boolean };

/** Sum daily points into 7-day buckets ending on the latest day. */
function toWeeks(points: TrendPoint[]): TrendPoint[] {
  const out: TrendPoint[] = [];
  for (let end = points.length; end > 0; end -= 7) {
    const chunk = points.slice(Math.max(0, end - 7), end);
    out.unshift({
      date: chunk[0].date,
      usd: chunk.reduce((n, p) => n + p.usd, 0),
      orders: chunk.reduce((n, p) => n + p.orders, 0),
      weekly: true,
    });
  }
  return out;
}

function TrendTip({ active, payload }: TipProps<TrendPoint>) {
  const pt = active ? payload?.[0]?.payload : undefined;
  if (!pt) return null;
  return (
    <TooltipCard
      title={`${pt.weekly ? "Week of " : ""}${fullDayFmt.format(parseDay(pt.date))}`}
      rows={[
        ["Revenue", formatMoney(pt.usd)],
        ["Orders", String(pt.orders)],
      ]}
    />
  );
}

export function RevenueTrend({ data }: { data: TrendPoint[] }) {
  const [range, setRange] = useState<30 | 90>(30);
  const [view, setView] = useState<"chart" | "table">("chart");
  const daily = useMemo(() => data.slice(-range), [data, range]);
  // 90 days of sparse daily sales read better as weekly totals.
  const points = useMemo(() => (range === 90 ? toWeeks(daily) : daily), [daily, range]);
  const total = points.reduce((n, p) => n + p.usd, 0);
  const orders = points.reduce((n, p) => n + p.orders, 0);

  return (
    <section aria-labelledby="rev-title" className="min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="rev-title" className="font-display text-[10px] uppercase tracking-[0.35em] text-taupe">
            Revenue trend · USD
          </h2>
          <p className="mt-2 text-sm text-taupe">
            <span className="text-ink">{formatMoney(total)}</span> from {orders} paid {orders === 1 ? "order" : "orders"} in the last {range} days
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Segmented
            label="Date range"
            value={range}
            onChange={setRange}
            options={[
              { value: 30, label: "30 days" },
              { value: 90, label: "90 days" },
            ]}
          />
          <Segmented label="Display" value={view} onChange={setView} options={VIEW_OPTIONS} />
        </div>
      </div>

      {view === "table" ? (
        <div className="mt-6 max-h-[300px] overflow-y-auto border-y border-hairline" data-lenis-prevent>
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-canvas">
              <tr className="text-left font-display text-[9px] uppercase tracking-[0.3em] text-taupe">
                <th className="py-2 font-normal">{range === 90 ? "Week" : "Day"}</th>
                <th className="py-2 text-right font-normal">Orders</th>
                <th className="py-2 text-right font-normal">Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline tabular-nums">
              {[...points].reverse().map((p) => (
                <tr key={p.date}>
                  <td className="py-2 text-taupe">
                    {p.weekly ? "Week of " : ""}
                    {fullDayFmt.format(parseDay(p.date))}
                  </td>
                  <td className="py-2 text-right">{p.orders}</td>
                  <td className="py-2 text-right">{formatMoney(p.usd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          className="mt-6 h-[300px]"
          role="img"
          aria-label={`${range === 90 ? "Weekly" : "Daily"} revenue for the last ${range} days, ${formatMoney(total)} in total`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke={C.grid} strokeWidth={1} />
              <XAxis
                dataKey="date"
                tickFormatter={(d: string) => dayFmt.format(parseDay(d))}
                tick={{ fill: C.axis, fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: C.grid }}
                minTickGap={28}
              />
              <YAxis
                tickFormatter={usdCompact}
                tick={{ fill: C.axis, fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={52}
                allowDecimals={false}
              />
              <Tooltip cursor={{ stroke: C.axis, strokeWidth: 1 }} content={<TrendTip />} />
              <Area
                type="linear"
                dataKey="usd"
                stroke={C.line}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill={C.line}
                fillOpacity={0.1}
                activeDot={{ r: 5, fill: C.line, stroke: C.surface, strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

type CategoryPoint = { key: string; label: string; usd: number; units: number; share: number };

function CategoryTip({ active, payload }: TipProps<CategoryPoint>) {
  const pt = active ? payload?.[0]?.payload : undefined;
  if (!pt) return null;
  return (
    <TooltipCard
      title={pt.label}
      rows={[
        ["Revenue", formatMoney(pt.usd)],
        ["Units", String(pt.units)],
        ["Share", `${pt.share}%`],
      ]}
    />
  );
}

export function SalesByCategory({ data }: { data: Omit<CategoryPoint, "share">[] }) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const total = data.reduce((n, d) => n + d.usd, 0);
  const rows = data.map((d) => ({ ...d, share: total ? Math.round((d.usd / total) * 100) : 0 }));

  return (
    <section aria-labelledby="cat-title" className="min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="cat-title" className="font-display text-[10px] uppercase tracking-[0.35em] text-taupe">
            Sales by category · USD
          </h2>
          <p className="mt-2 text-sm text-taupe">All-time paid revenue</p>
        </div>
        <Segmented label="Display" value={view} onChange={setView} options={VIEW_OPTIONS} />
      </div>

      {view === "table" ? (
        <table className="mt-6 w-full border-y border-hairline text-sm">
          <thead>
            <tr className="text-left font-display text-[9px] uppercase tracking-[0.3em] text-taupe">
              <th className="py-2 font-normal">Category</th>
              <th className="py-2 text-right font-normal">Units</th>
              <th className="py-2 text-right font-normal">Revenue</th>
              <th className="py-2 text-right font-normal">Share</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline tabular-nums">
            {rows.map((d) => (
              <tr key={d.key}>
                <td className="py-2">{d.label}</td>
                <td className="py-2 text-right text-taupe">{d.units}</td>
                <td className="py-2 text-right">{formatMoney(d.usd)}</td>
                <td className="py-2 text-right text-taupe">{d.share}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="mt-6" style={{ height: Math.max(220, rows.length * 44) }} role="img" aria-label="Revenue by category">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 56, bottom: 0, left: 0 }} barCategoryGap={12}>
              <CartesianGrid horizontal={false} stroke={C.grid} strokeWidth={1} />
              <XAxis type="number" hide domain={[0, "dataMax"]} />
              <YAxis
                type="category"
                dataKey="label"
                width={72}
                tick={{ fill: C.axis, fontSize: 12 }}
                tickLine={false}
                axisLine={{ stroke: C.grid }}
              />
              <Tooltip cursor={{ fill: "var(--stone)", fillOpacity: 0.5 }} content={<CategoryTip />} />
              <Bar dataKey="usd" fill={C.bar} barSize={14} radius={[0, 4, 4, 0]} isAnimationActive={false}>
                <LabelList
                  dataKey="usd"
                  position="right"
                  formatter={(v: unknown) => usdCompact(Number(v))}
                  style={{ fill: "var(--ink)", fontSize: 11 }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
