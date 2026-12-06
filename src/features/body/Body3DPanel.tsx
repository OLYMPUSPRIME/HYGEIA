"use client";
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { Pause, Play, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { useReducedMotion } from "framer-motion";
import { MEASUREMENT_KEYS, MEASUREMENT_LABELS, type MeasurementKey, type MeasurementSession, type Measurements } from "@/types/health";
import { prettyMethod, type MeasurementComparison } from "@/lib/derive";
import { formatDate } from "@/lib/utils/dates";
import { fmt, signed } from "@/lib/utils/misc";
import { Segmented } from "@/components/ui/Primitives";
import { DoodleLoader } from "@/components/ui/DoodleLoader";
import type { CompareMode, ViewName } from "@/components/three/BodyScene";

const BodyScene = dynamic(() => import("@/components/three/BodyScene"), {
  ssr: false,
  loading: () => <DoodleLoader label="Sculpting your 3D model…" />,
});

/** Only values measured as a circumference shape the 3D body (front-only shoulder etc. are skipped). */
function geometryValues(s: MeasurementSession | undefined): { values: Measurements; has: Partial<Record<MeasurementKey, boolean>> } {
  const values: Measurements = {};
  const has: Partial<Record<MeasurementKey, boolean>> = {};
  if (!s) return { values, has };
  for (const k of MEASUREMENT_KEYS) {
    const v = s.values[k];
    if (v == null) continue;
    has[k] = true;
    const m = s.methods[k];
    if (!m || /circum/i.test(m)) values[k] = v;
  }
  return { values, has };
}

export function Body3DPanel({ sessions, comparisons }: { sessions: MeasurementSession[]; comparisons: MeasurementComparison[] }) {
  const reduce = useReducedMotion();
  const reliable = sessions.filter((s) => s.includeInProgress);
  const startS = reliable[0];
  const latestS = reliable[reliable.length - 1];
  const { start, latest } = useMemo(() => {
    const s = geometryValues(startS);
    const l = geometryValues(latestS);
    // If only one session has a usable value for a site, give both figures the same value
    // so the overlay never shows a change that wasn't actually measured.
    for (const k of MEASUREMENT_KEYS) {
      if (s.values[k] == null && l.values[k] != null) s.values[k] = l.values[k];
      else if (l.values[k] == null && s.values[k] != null) l.values[k] = s.values[k];
    }
    return { start: s, latest: l };
  }, [startS, latestS]);

  const [mode, setMode] = useState<CompareMode>(reliable.length > 1 ? "overlay" : "latest");
  const [selected, setSelected] = useState<MeasurementKey | null>("waistCm");
  const [view, setView] = useState<{ name: ViewName; token: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [autoRotate, setAutoRotate] = useState(false);
  const [resetToken, setResetToken] = useState(0);
  const sel = comparisons.find((c) => c.key === selected);
  const nonCirc = (s: MeasurementSession | undefined, k: MeasurementKey) => !!s && s.values[k] != null && !!s.methods[k] && !/circum/i.test(s.methods[k]!);
  const skippedForShape = MEASUREMENT_KEYS.filter((k) => nonCirc(startS, k) || nonCirc(latestS, k));

  return (
    <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
      <div className="sketch relative overflow-hidden bg-[radial-gradient(circle_at_50%_35%,#fffdf7,#f3ead9)] p-0">
        <div className="absolute left-3 top-3 z-10 flex flex-wrap gap-2">
          <Segmented<CompareMode>
            label="Comparison mode"
            value={mode}
            onChange={setMode}
            color="var(--color-sky)"
            options={[
              { value: "latest", label: "Latest" },
              { value: "overlay", label: "Overlay" },
              { value: "side", label: "Side by side" },
            ]}
          />
        </div>
        <span className="sticker absolute right-3 top-3 z-10 hidden sm:inline-flex" style={{ ["--st" as string]: "var(--color-sun-soft)" }}>
          Illustrative model · not a body scan
        </span>
        <div className="h-[460px] w-full touch-none md:h-[560px]">
          <BodyScene
            start={start.values}
            latest={latest.values}
            hasStart={start.has}
            hasLatest={latest.has}
            startLabel={startS ? `start · ${formatDate(startS.date)}` : "start"}
            latestLabel={latestS ? `latest · ${formatDate(latestS.date)}` : "latest"}
            mode={mode}
            selected={selected}
            onSelect={setSelected}
            view={view}
            zoom={zoom}
            autoRotate={autoRotate && !reduce}
            resetToken={resetToken}
            onUserInteract={() => setView(null)}
          />
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2 border-t-[2.5px] border-ink bg-paper/90 p-3">
          {(["front", "back", "left", "right"] as ViewName[]).map((v) => (
            <button key={v} type="button" className="btn btn-sm capitalize" onClick={() => setView({ name: v, token: Date.now() })}>
              {v}
            </button>
          ))}
          <button type="button" className="btn btn-sm btn-sky" aria-pressed={autoRotate} onClick={() => setAutoRotate((a) => !a)} disabled={!!reduce} title={reduce ? "Disabled: reduced motion is on" : undefined}>
            {autoRotate ? <Pause size={16} /> : <Play size={16} />} 360°
          </button>
          <button type="button" className="btn btn-sm" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(2.2, z * 1.2))}><ZoomIn size={16} /></button>
          <button type="button" className="btn btn-sm" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.55, z / 1.2))}><ZoomOut size={16} /></button>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => { setZoom(1); setAutoRotate(false); setResetToken((t) => t + 1); }}>
            <RotateCcw size={16} /> Reset
          </button>
        </div>
        <p className="px-4 pb-3 pt-1 text-center text-xs text-ink-soft">
          Drag to rotate · pinch or scroll to zoom. {mode === "overlay" && "Blue = latest shape; coral halo = where the starting shape was larger."}
        </p>
      </div>

      {/* ─── marker detail ─── */}
      <div className="flex flex-col gap-4">
        <div className="sketch tape p-5" style={{ ["--tape" as string]: "var(--color-sky)" }}>
          <p className="hand text-xl text-ink-soft">tap a tape ring or pick a site</p>
          <label className="sr-only" htmlFor="site">Measurement site</label>
          <select id="site" className="field mt-2" value={selected ?? ""} onChange={(e) => setSelected(e.target.value as MeasurementKey)}>
            {MEASUREMENT_KEYS.map((k) => (
              <option key={k} value={k}>
                {MEASUREMENT_LABELS[k]}
                {comparisons.find((c) => c.key === k)?.current == null ? " — no data" : ""}
              </option>
            ))}
          </select>
          {sel && (
            <div className="mt-4" aria-live="polite">
              <h3 className="display text-3xl font-extrabold uppercase">{sel.label}</h3>
              {sel.current == null ? (
                <p className="mt-2 text-ink-soft">No reliable {sel.label.toLowerCase()} measurement recorded yet. The model uses a neutral reference shape here.</p>
              ) : (
                <dl className="mt-3 grid grid-cols-2 gap-3">
                  <div className="rounded-xl border-2 border-ink bg-paper-2 p-3">
                    <dt className="text-xs font-bold uppercase text-ink-soft">Starting</dt>
                    <dd className="display tabular text-2xl font-extrabold">{fmt(sel.start, "cm")}</dd>
                    <dd className="text-xs text-ink-soft">{formatDate(sel.startDate)}{sel.startMethod ? ` · ${prettyMethod(sel.startMethod)}` : ""}</dd>
                  </div>
                  <div className="rounded-xl border-2 border-ink bg-sky-soft p-3">
                    <dt className="text-xs font-bold uppercase text-ink-soft">Current</dt>
                    <dd className="display tabular text-2xl font-extrabold">{fmt(sel.current, "cm")}</dd>
                    <dd className="text-xs text-ink-soft">{formatDate(sel.currentDate)}{sel.currentMethod ? ` · ${prettyMethod(sel.currentMethod)}` : ""}</dd>
                  </div>
                  <div className="col-span-2 rounded-xl border-2 border-dashed border-ink p-3">
                    {sel.comparable && sel.diff !== null ? (
                      <p className="tabular text-lg font-bold">
                        <span className={sel.diff <= 0 ? "text-forest" : "text-coral-deep"}>
                          {sel.diff < 0 ? "▼" : sel.diff > 0 ? "▲" : "■"} {signed(sel.diff, "cm")}
                        </span>{" "}
                        <span className="text-ink-soft">({signed(sel.pct ?? 0, "%")})</span>
                      </p>
                    ) : (
                      <p className="font-semibold">{sel.reason}</p>
                    )}
                    <p className="mt-1 text-xs text-ink-soft">Last updated {formatDate(sel.currentDate)}</p>
                  </div>
                </dl>
              )}
            </div>
          )}
        </div>
        <div className="notice text-sm">
          <b>About this model:</b> circumference measurements can’t reconstruct a real body, so this is an illustrative figure whose
          torso, leg and head widths follow your recorded circumferences. Sites without data use a neutral reference shape.
          {skippedForShape.length > 0 && (
            <> Not used for the shape (different method): {skippedForShape.map((k) => MEASUREMENT_LABELS[k]).join(", ")}.</>
          )}
        </div>
      </div>
    </div>
  );
}
