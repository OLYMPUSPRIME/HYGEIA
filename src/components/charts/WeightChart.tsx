"use client";
import { useMemo, useState } from "react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { WeightEntry } from "@/types/health";
import { addDays, dateSortKey, formatDate } from "@/lib/utils/dates";
import { round, signed } from "@/lib/utils/misc";
import { Segmented } from "@/components/ui/Primitives";

type Range = "1W" | "1M" | "3M" | "ALL";

const INK = "#1f2421";
const GRID = "rgba(31,36,33,0.12)";

interface Pt {
  t: number;
  weight: number;
  date: string;
  label: string;
  delta: number | null;
  source: string;
  approx: boolean;
}

function SketchTooltip({ active, payload }: { active?: boolean; payload?: { payload: Pt }[] }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-[12px_16px_10px_18px] border-[2.5px] border-ink bg-[#fffdf7] px-3 py-2 text-sm shadow-[3px_3px_0_#1f2421]">
      <p className="font-bold">{p.label}{p.approx ? " (approx.)" : ""}</p>
      <p className="display tabular text-xl font-extrabold">{p.weight} kg</p>
      {p.delta !== null && (
        <p className="tabular text-ink-soft">
          {p.delta < 0 ? "▼" : p.delta > 0 ? "▲" : "■"} {signed(p.delta, "kg", 2)} vs previous entry
        </p>
      )}
      <p className="mt-1 text-[11px] text-ink-mute">{p.source}</p>
    </div>
  );
}

export function WeightChart({ entries, goal, start }: { entries: WeightEntry[]; goal: number | null; start: number | null }) {
  const [range, setRange] = useState<Range>("ALL");
  const all: Pt[] = useMemo(
    () =>
      entries.map((e, i) => ({
        t: dateSortKey(e.date),
        weight: e.weightKg,
        date: e.date,
        label: formatDate(e.date, e.datePrecision),
        delta: i > 0 ? round(e.weightKg - entries[i - 1].weightKg, 2) : null,
        source: e.source.label,
        approx: e.datePrecision !== "day",
      })),
    [entries],
  );
  const last = all[all.length - 1];
  const data = useMemo(() => {
    if (!last || range === "ALL") return all;
    const days = range === "1W" ? 7 : range === "1M" ? 30 : 90;
    const from = dateSortKey(addDays(last.date, -days));
    return all.filter((p) => p.t >= from);
  }, [all, last, range]);

  if (!all.length) return null;

  const ws = data.map((d) => d.weight);
  const lo = Math.min(...ws, ...(goal !== null && range === "ALL" ? [goal] : []));
  const hi = Math.max(...ws);
  const pad = Math.max(0.5, (hi - lo) * 0.12);
  const first = data[0];
  const change = first && last ? round(last.weight - first.weight, 2) : null;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <Segmented<Range>
          label="Chart range"
          value={range}
          onChange={setRange}
          color="var(--color-sky)"
          options={[
            { value: "1W", label: "Week" },
            { value: "1M", label: "Month" },
            { value: "3M", label: "3 months" },
            { value: "ALL", label: "All time" },
          ]}
        />
        {change !== null && data.length > 1 && (
          <p className="tabular text-sm font-semibold">
            {first.label} → {last.label}:{" "}
            <span className={change <= 0 ? "text-forest" : "text-coral-deep"}>
              {change < 0 ? "▼" : change > 0 ? "▲" : "■"} {signed(change, "kg", 2)}
            </span>
          </p>
        )}
      </div>
      {data.length < 2 ? (
        <p className="notice">Only {data.length} entry in this window — try a longer range.</p>
      ) : (
        <div className="h-[300px] w-full md:h-[360px]" role="img" aria-label={`Weight chart, ${data.length} entries from ${first.label} to ${last.label}`}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 16, right: 16, bottom: 4, left: -8 }}>
              <defs>
                <linearGradient id="wfill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#8ec9f0" stopOpacity={0.45} />
                  <stop offset="100%" stopColor="#8ec9f0" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={GRID} strokeDasharray="4 6" vertical={false} />
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={["dataMin", "dataMax"]}
                tickFormatter={(t: number) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                tick={{ fill: "#4a514c", fontSize: 12 }}
                axisLine={{ stroke: INK, strokeWidth: 2 }}
                tickLine={false}
                minTickGap={28}
              />
              <YAxis
                domain={[Math.floor(lo - pad), Math.ceil(hi + pad)]}
                tick={{ fill: "#4a514c", fontSize: 12 }}
                axisLine={false}
                tickLine={false}
                width={48}
                unit=" kg"
                allowDecimals={false}
              />
              <Tooltip content={<SketchTooltip />} cursor={{ stroke: INK, strokeWidth: 1.5, strokeDasharray: "4 4" }} />
              {goal !== null && (
                <ReferenceLine y={goal} stroke="#2f6b52" strokeDasharray="8 6" strokeWidth={2} label={{ value: `goal ${goal} kg`, position: "insideBottomRight", fill: "#1f4d3a", fontSize: 13, fontWeight: 700 }} />
              )}
              {start !== null && range === "ALL" && (
                <ReferenceLine y={start} stroke="#6f7670" strokeDasharray="2 5" strokeWidth={1.5} label={{ value: `start ${start} kg`, position: "insideTopRight", fill: "#4a514c", fontSize: 12 }} />
              )}
              <Area dataKey="weight" type="monotone" fill="url(#wfill)" stroke="none" isAnimationActive animationDuration={900} />
              <Line
                dataKey="weight"
                type="monotone"
                stroke="#1f4d3a"
                strokeWidth={2.5}
                dot={{ r: 4, fill: "#fffdf7", stroke: "#1f4d3a", strokeWidth: 2 }}
                activeDot={{ r: 7, fill: "#ff7b5c", stroke: INK, strokeWidth: 2 }}
                isAnimationActive
                animationDuration={1100}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

/** Change between the first and last recorded entry within each calendar month. */
export function MonthlyChangeChart({ entries }: { entries: WeightEntry[] }) {
  const data = useMemo(() => {
    const byMonth = new Map<string, WeightEntry[]>();
    for (const e of entries) {
      const k = e.date.slice(0, 7);
      byMonth.set(k, [...(byMonth.get(k) ?? []), e]);
    }
    return [...byMonth.entries()].map(([k, list]) => {
      const change = round(list[list.length - 1].weightKg - list[0].weightKg, 2);
      return { month: formatDate(k, "month"), change, entries: list.length, label: signed(change, "kg", 2) };
    });
  }, [entries]);
  if (data.length < 2) return null;
  return (
    <div className="h-[230px] w-full" role="img" aria-label="Monthly weight change bar chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 22, right: 8, bottom: 0, left: -12 }}>
          <CartesianGrid stroke={GRID} strokeDasharray="4 6" vertical={false} />
          <XAxis dataKey="month" tick={{ fill: "#4a514c", fontSize: 12 }} axisLine={{ stroke: INK, strokeWidth: 2 }} tickLine={false} />
          <YAxis
            tick={{ fill: "#4a514c", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            unit=" kg"
            width={52}
            domain={[(min: number) => Math.min(0, Math.floor(min - 1.5)), (max: number) => Math.max(0, Math.ceil(max + 1.5))]}
          />
          <ReferenceLine y={0} stroke={INK} strokeWidth={1.5} />
          <Tooltip
            cursor={{ fill: "rgba(31,36,33,0.06)" }}
            content={({ active, payload }) =>
              active && payload?.length ? (
                <div className="rounded-xl border-[2.5px] border-ink bg-[#fffdf7] px-3 py-2 text-sm shadow-[3px_3px_0_#1f2421]">
                  <p className="font-bold">{(payload[0].payload as { month: string }).month}</p>
                  <p className="tabular">{(payload[0].payload as { label: string }).label} (first → last entry)</p>
                  <p className="text-ink-mute">{(payload[0].payload as { entries: number }).entries} entries</p>
                </div>
              ) : null
            }
          />
          <Bar dataKey="change" radius={[4, 4, 4, 4]} maxBarSize={46} isAnimationActive>
            {data.map((d) => (
              <Cell key={d.month} fill={d.change <= 0 ? "#2f6b52" : "#ff7b5c"} stroke={INK} strokeWidth={1.5} />
            ))}
            <LabelList
              dataKey="change"
              content={(props) => {
                const { x, y, width, height, value } = props as { x: number; y: number; width: number; height: number; value: number };
                const neg = value < 0;
                // label just beyond the end of the bar (below for losses, above for gains)
                const ty = neg ? Number(y) + Math.abs(Number(height)) + 14 : Number(y) - 6;
                return (
                  <text x={Number(x) + Number(width) / 2} y={ty} textAnchor="middle" fill={INK} fontSize={12} fontWeight={700}>
                    {signed(value, "", 2)}
                  </text>
                );
              }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
