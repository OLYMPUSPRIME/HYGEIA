"use client";
import { useState } from "react";
import { Target } from "lucide-react";
import { useHealth } from "@/lib/store/HealthProvider";
import { compareMeasurements, prettyMethod } from "@/lib/derive";
import { formatDate } from "@/lib/utils/dates";
import { fmt, round, signed } from "@/lib/utils/misc";
import { MEASUREMENT_KEYS, MEASUREMENT_LABELS } from "@/types/health";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, Modal, ProgressBar, Reveal, SectionTitle, SourceTag, Stat, VerificationBadge } from "@/components/ui/Primitives";
import { BodyTape } from "@/components/doodles/Illustrations";
import { Sparkle } from "@/components/doodles/Decor";
import { MonthlyChangeChart, WeightChart } from "@/components/charts/WeightChart";
import { Body3DPanel } from "./Body3DPanel";
import { MeasurementForm } from "./MeasurementForm";
import { ImportWorkflow } from "@/features/import/ImportWorkflow";

export function BodyView() {
  const { all, ws, setPreferences, toast, remove } = useHealth();
  const comps = compareMeasurements(all.measurements);
  const [goalOpen, setGoalOpen] = useState(false);
  const [goalDraft, setGoalDraft] = useState(String(ws.goal ?? ""));
  const [showLog, setShowLog] = useState(false);
  const lost = ws.change !== null ? -ws.change : null;

  return (
    <div>
      <PageHeader
        eyebrow="📏 Body"
        title="My Body Journey"
        subtitle="Every Measurement Tells a Story."
        color="var(--color-sky)"
        annotation={ws.valid.length ? `${ws.valid.length} weigh-ins · ${all.measurements.length} measuring sessions` : undefined}
        illustration={<BodyTape className="w-full" />}
      >
        <a href="#add-entry" className="btn btn-sky">Add weigh-in or measurements</a>
        <a href="#import-body" className="btn">Import body data</a>
      </PageHeader>

      {/* ─── Weight tracker ─── */}
      <SectionTitle kicker="the scale's side of the story" color="var(--color-sky-soft)">Weight tracker</SectionTitle>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        <Stat label="Starting" value={fmt(ws.start?.weightKg)} unit="kg" hint={ws.start ? formatDate(ws.start.date, ws.start.datePrecision) : "—"} color="var(--color-paper-2)" rotate={-1} />
        <Stat label="Current" value={fmt(ws.current?.weightKg)} unit="kg" hint={ws.current ? formatDate(ws.current.date, ws.current.datePrecision) : "—"} color="var(--color-sky-soft)" rotate={0.8} />
        <Stat
          label="Goal"
          value={ws.goal !== null ? fmt(ws.goal) : "—"}
          unit={ws.goal !== null ? "kg" : ""}
          hint={
            <button type="button" className="underline decoration-wavy" onClick={() => { setGoalDraft(String(ws.goal ?? "")); setGoalOpen(true); }}>
              {all.goalSource === "source" ? "from weight.md · edit" : all.goalSource === "user" ? "set by you · edit" : "set a goal"}
            </button>
          }
          color="var(--color-mint-soft)"
          rotate={-0.6}
        />
        <Stat label={lost !== null && lost < 0 ? "Total gained" : "Total lost"} value={lost !== null ? fmt(Math.abs(lost), "", 2) : "—"} unit="kg" hint={ws.pctChange !== null ? `${signed(ws.pctChange, "%")} from start` : ""} color="var(--color-sun-soft)" rotate={1} />
        <Stat label="This week" value={ws.weekChange !== null ? signed(ws.weekChange, "", 2) : "—"} unit="kg" hint="vs entry ≥7 days earlier" color="var(--color-paper-2)" rotate={-0.8} />
        <Stat label="Last 30 days" value={ws.monthChange !== null ? signed(ws.monthChange, "", 2) : "—"} unit="kg" hint="vs entry ≥30 days earlier" color="var(--color-paper-2)" rotate={0.6} />
      </div>

      {ws.goal !== null && ws.progressToGoal !== null && (
        <div className="mt-6 max-w-3xl">
          <ProgressBar label={`Progress to ${ws.goal} kg goal`} value={round(ws.progressToGoal, 1)} max={100} unit="%" color="var(--color-forest-2)" />
          <p className="hand mt-1 text-xl text-forest">{ws.remaining !== null && ws.remaining > 0 ? `${fmt(ws.remaining, "kg", 2)} to go!` : "Goal reached 🎉"}</p>
        </div>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.7fr_1fr]">
        <Card className="relative">
          <Sparkle size={30} className="absolute -right-3 -top-3" />
          <WeightChart entries={ws.valid} goal={ws.goal} start={ws.start?.weightKg ?? null} />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-ink-soft">Lines connect recorded entries only — days without a weigh-in are not filled in.</p>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setShowLog((s) => !s)} aria-expanded={showLog}>
              {showLog ? "Hide" : "Show"} table view
            </button>
          </div>
          {showLog && (
            <div className="mt-3 max-h-[360px] overflow-auto rounded-xl border-2 border-ink">
              <table className="w-full text-sm">
                <caption className="sr-only">Weight log</caption>
                <thead className="sticky top-0 bg-paper-2 text-left text-xs uppercase"><tr><th className="p-2">Date</th><th className="p-2">Weight</th><th className="p-2">Change</th><th className="p-2">Source</th><th className="p-2"><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {[...all.weightEntries].reverse().map((w, i, arr) => {
                    const prev = arr.slice(i + 1).find((x) => x.includeInProgress);
                    return (
                      <tr key={w.id} className={`border-t border-ink/15 ${w.includeInProgress ? "" : "text-ink-mute line-through"}`}>
                        <td className="tabular p-2">{formatDate(w.date, w.datePrecision)}</td>
                        <td className="tabular p-2 font-bold">{w.weightKg} kg</td>
                        <td className="tabular p-2">{prev && w.includeInProgress ? signed(round(w.weightKg - prev.weightKg, 2), "", 2) : "—"}</td>
                        <td className="p-2"><SourceTag source={w.source} /></td>
                        <td className="p-2 text-right">
                          {!w.readOnly && (
                            <button type="button" className="text-xs font-bold text-coral-deep underline" onClick={async () => { await remove("weightEntries", [w.id]); toast("Weigh-in removed", "info"); }}>
                              delete
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <Card alt>
          <p className="hand text-2xl">month by month</p>
          <p className="text-xs text-ink-soft">First → last recorded entry within each month</p>
          <MonthlyChangeChart entries={ws.valid} />
          {ws.milestones.length > 0 && (
            <div className="mt-4">
              <p className="font-bold">Milestones (computed from your log)</p>
              <ul className="mt-2 space-y-2">
                {ws.milestones.map((m) => (
                  <li key={m.kgLost} className="flex items-center gap-3 rounded-xl border-2 border-ink bg-sun-soft px-3 py-2">
                    <span className="text-xl" aria-hidden>{m.kgLost >= 10 ? "🥇" : "⭐"}</span>
                    <span className="text-sm"><b>{m.kgLost} kg down</b> — first reached {formatDate(m.date)} at {m.weightKg} kg</span>
                  </li>
                ))}
                {ws.nextMilestone && ws.start && (
                  <li className="flex items-center gap-3 rounded-xl border-2 border-dashed border-ink px-3 py-2 text-sm text-ink-soft">
                    <Target size={18} /> Next: {ws.nextMilestone} kg down at {round(ws.start.weightKg - ws.nextMilestone, 2)} kg
                  </li>
                )}
              </ul>
            </div>
          )}
        </Card>
      </div>

      {/* ─── 3D ─── */}
      <SectionTitle kicker="spin it, zoom it, tap the tape rings" color="var(--color-sky-soft)">3D body view</SectionTitle>
      <Body3DPanel sessions={all.measurements} comparisons={comps} />

      {/* ─── Measurement comparison ─── */}
      <SectionTitle kicker="first reliable session vs latest reliable session" color="var(--color-mint)">Measurement comparison</SectionTitle>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {comps
          .filter((c) => c.current !== null)
          .map((c, i) => (
            <Reveal key={c.key} delay={i * 0.04}>
              <div className="sketch-soft h-full bg-[#fffdf7] p-4" style={{ transform: `rotate(${i % 2 ? 0.7 : -0.7}deg)` }}>
                <div className="flex items-start justify-between gap-2">
                  <p className="display text-xl font-extrabold uppercase">{c.label}</p>
                  {c.comparable && c.diff !== null ? (
                    <span className={`sticker ${c.diff <= 0 ? "" : ""}`} style={{ ["--st" as string]: c.diff < 0 ? "var(--color-mint)" : c.diff > 0 ? "var(--color-coral-soft)" : "var(--color-paper-2)" }}>
                      {c.diff < 0 ? "▼" : c.diff > 0 ? "▲" : "■"} {signed(c.diff, "cm")}
                    </span>
                  ) : (
                    <span className="sticker" style={{ ["--st" as string]: "var(--color-paper-3)" }}>n/c</span>
                  )}
                </div>
                <p className="tabular mt-2 text-sm">
                  <span className="text-ink-soft">{formatDate(c.startDate)}:</span> <b>{fmt(c.start, "cm")}</b>
                  {c.startMethod && <span className="text-xs text-ink-mute"> ({prettyMethod(c.startMethod)})</span>}
                </p>
                <p className="tabular text-sm">
                  <span className="text-ink-soft">{formatDate(c.currentDate)}:</span> <b>{fmt(c.current, "cm")}</b>
                  {c.currentMethod && <span className="text-xs text-ink-mute"> ({prettyMethod(c.currentMethod)})</span>}
                </p>
                {c.comparable && c.pct !== null ? (
                  <p className="tabular mt-1 text-xs text-ink-soft">{signed(c.pct, "%")} change</p>
                ) : (
                  <p className="mt-1 text-xs font-semibold text-coral-deep">{c.reason}</p>
                )}
              </div>
            </Reveal>
          ))}
      </div>
      {comps.some((c) => c.current === null) && (
        <p className="mt-3 text-sm text-ink-soft">
          Not recorded yet: {comps.filter((c) => c.current === null).map((c) => c.label).join(", ")}. Changes are never summed across body regions.
        </p>
      )}

      {/* ─── Sessions ─── */}
      <SectionTitle kicker="every session is kept — even the ones you invalidated" color="var(--color-sun)">Measurement history</SectionTitle>
      <div className="overflow-x-auto rounded-2xl border-[2.5px] border-ink bg-[#fffdf7] shadow-[4px_4px_0_var(--color-ink)]">
        <table className="w-full min-w-[720px] text-sm">
          <caption className="sr-only">Measurement sessions</caption>
          <thead className="bg-sky-soft text-left text-xs uppercase">
            <tr>
              <th scope="col" className="p-3">Date</th>
              {MEASUREMENT_KEYS.filter((k) => all.measurements.some((m) => m.values[k] != null)).map((k) => (
                <th key={k} scope="col" className="p-3">{MEASUREMENT_LABELS[k]}</th>
              ))}
              <th scope="col" className="p-3">Status</th>
              <th scope="col" className="p-3">Source</th>
            </tr>
          </thead>
          <tbody>
            {[...all.measurements].reverse().map((m) => (
              <tr key={m.id} className={`border-t-2 border-dashed border-ink/20 ${m.includeInProgress ? "" : "bg-coral-soft/40"}`}>
                <th scope="row" className="tabular p-3 text-left">{formatDate(m.date, m.datePrecision)}</th>
                {MEASUREMENT_KEYS.filter((k) => all.measurements.some((s) => s.values[k] != null)).map((k) => (
                  <td key={k} className={`tabular p-3 ${m.includeInProgress ? "" : "text-ink-mute line-through"}`}>
                    {m.values[k] ?? "—"}
                    {m.methods[k] && <span className="block text-[10px] text-ink-mute">{prettyMethod(m.methods[k])}</span>}
                  </td>
                ))}
                <td className="p-3">
                  <VerificationBadge v={m.status} />
                  {!m.includeInProgress && <span className="mt-1 block text-[10px] text-ink-soft">excluded from progress</span>}
                </td>
                <td className="p-3"><SourceTag source={m.source} /></td>
              </tr>
            ))}
            {all.measurements.length === 0 && (
              <tr><td colSpan={12} className="p-6 text-center text-ink-soft">No measuring sessions yet — add your first below.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {all.bodyRules.length > 0 && (
        <details className="mt-4 rounded-2xl border-2 border-dashed border-ink p-4 text-sm">
          <summary className="cursor-pointer font-bold">Measurement rules & notes from your files</summary>
          <ul className="mt-2 list-inside list-disc space-y-1 text-ink-soft">{all.bodyRules.map((r) => <li key={r}>{r}</li>)}</ul>
        </details>
      )}

      {/* ─── Add entry ─── */}
      <div id="add-entry" className="scroll-mt-24">
        <SectionTitle kicker="dated, validated, never overwrites history" color="var(--color-coral-soft)">Add an entry</SectionTitle>
        <Card tape="var(--color-sky)">
          <MeasurementForm />
        </Card>
      </div>

      <div id="import-body" className="scroll-mt-24">
        <SectionTitle kicker="Markdown, CSV or JSON — previewed before anything is saved" color="var(--color-lavender-soft)">Import body data</SectionTitle>
        <Card alt>
          <ImportWorkflow lockCategory="body" />
        </Card>
      </div>

      <Modal open={goalOpen} onClose={() => setGoalOpen(false)} title="Goal weight">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const n = goalDraft.trim() === "" ? null : Number(goalDraft);
            if (n !== null && (!Number.isFinite(n) || n < 30 || n > 300)) return toast("Enter a goal between 30 and 300 kg", "error");
            await setPreferences({ goalWeightKg: n });
            toast(n === null ? "Using the goal from your files" : `Goal set to ${n} kg`);
            setGoalOpen(false);
          }}
          className="space-y-4"
        >
          <div>
            <label className="label" htmlFor="goal">Goal weight (kg)</label>
            <input id="goal" className="field tabular" type="number" step="0.1" inputMode="decimal" value={goalDraft} onChange={(e) => setGoalDraft(e.target.value)} />
            <p className="mt-1 text-xs text-ink-soft">Leave empty to use the target from your files{all.goalSource ? "" : " (none found)"}.</p>
          </div>
          <button className="btn btn-primary">Save goal</button>
        </form>
      </Modal>
    </div>
  );
}
