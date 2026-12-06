"use client";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useHealth } from "@/lib/store/HealthProvider";
import { badges, fitnessStats } from "@/lib/derive";
import { formatDate, formatDateLong, todayISO } from "@/lib/utils/dates";
import { cn, sum, uid } from "@/lib/utils/misc";
import { issuesToMap, workoutSchema } from "@/lib/validation/schemas";
import type { Intensity, Workout } from "@/types/health";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, EmptyState, Modal, SectionTitle, SourceTag, Stat } from "@/components/ui/Primitives";
import { Dumbbells } from "@/components/doodles/Illustrations";
import { Star } from "@/components/doodles/Decor";
import { ImportWorkflow } from "@/features/import/ImportWorkflow";

/** Sequential single-hue ramp (sun), light → dark, for minutes per day. */
const RAMP = ["#fff6dc", "#ffe39a", "#ffcc4d", "#e0a000", "#9c6b00"];
const rampFor = (min: number) => (min <= 0 ? null : min < 20 ? RAMP[0] : min < 40 ? RAMP[1] : min < 60 ? RAMP[2] : min < 90 ? RAMP[3] : RAMP[4]);

const TYPE_EMOJI: [RegExp, string][] = [
  [/walk/i, "🚶"], [/run|jog/i, "🏃"], [/cycl|bike/i, "🚴"], [/swim/i, "🏊"], [/yoga|stretch/i, "🧘"],
  [/strength|weights?|gym|lift/i, "🏋️"], [/hiit|circuit/i, "⚡"], [/dance/i, "💃"], [/sport|cricket|football|badminton|tennis/i, "🏸"],
];
const emojiFor = (t: string) => TYPE_EMOJI.find(([re]) => re.test(t))?.[1] ?? "💪";

export function FitnessView() {
  const { all, ws, today, remove, toast } = useHealth();
  const fs = fitnessStats(all.workouts, today);
  const list = badges(all.workouts, fs, ws);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [formDate, setFormDate] = useState<string | null>(null);

  const byDay = useMemo(() => {
    const m = new Map<string, Workout[]>();
    all.workouts.forEach((w) => m.set(w.date, [...(m.get(w.date) ?? []), w]));
    return m;
  }, [all.workouts]);

  const days = useMemo(() => {
    const [y, mo] = month.split("-").map(Number);
    const first = new Date(y, mo - 1, 1);
    const lead = (first.getDay() + 6) % 7;
    const count = new Date(y, mo, 0).getDate();
    return [
      ...Array.from({ length: lead }, () => null),
      ...Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`),
    ];
  }, [month]);

  const shiftMonth = (n: number) => {
    const [y, mo] = month.split("-").map(Number);
    const d = new Date(y, mo - 1 + n, 1);
    setMonth(todayISO(d).slice(0, 7));
  };

  return (
    <div>
      <PageHeader
        eyebrow="🏋️ Fitness"
        title="My Fitness Journey"
        subtitle="Small Steps. Stronger Every Day."
        color="var(--color-sun)"
        annotation={fs.total ? `${fs.total} sessions logged` : "your first session starts the streak"}
        illustration={<Dumbbells className="w-full" />}
      >
        <button type="button" className="btn btn-sun" onClick={() => setFormDate(today)}><Plus size={18} /> Log a workout</button>
        <a href="#import-fitness" className="btn">Import CSV / JSON</a>
      </PageHeader>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        <Stat label="Workouts" value={fs.total} color="var(--color-sun-soft)" rotate={-1} />
        <Stat label="Minutes moved" value={fs.totalMinutes} color="var(--color-paper-2)" rotate={0.7} />
        <Stat label="Current streak" value={fs.currentStreak} unit="days" color="var(--color-coral-soft)" rotate={-0.5} />
        <Stat label="Best streak" value={fs.longestStreak} unit="days" color="var(--color-paper-2)" rotate={0.9} />
        <Stat label="Consistency" value={fs.consistencyPct !== null ? `${fs.consistencyPct}%` : "—"} hint="weeks with ≥1 workout" color="var(--color-mint-soft)" rotate={-0.8} />
        <Stat label="Last 30 days" value={fs.last30} unit="sessions" hint={`${fs.activeDays30} active days`} color="var(--color-sky-soft)" rotate={0.5} />
      </div>

      {/* ─── Calendar ─── */}
      <SectionTitle kicker="darker = more minutes that day" color="var(--color-sun-soft)">Workout calendar</SectionTitle>
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <button type="button" className="btn btn-sm" aria-label="Previous month" onClick={() => shiftMonth(-1)}><ChevronLeft size={18} /></button>
            <p className="display text-2xl font-extrabold">{formatDate(month, "month")}</p>
            <button type="button" className="btn btn-sm" aria-label="Next month" onClick={() => shiftMonth(1)}><ChevronRight size={18} /></button>
          </div>
          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold uppercase text-ink-soft" aria-hidden>
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d}>{d}</span>)}
          </div>
          <div className="mt-1.5 grid grid-cols-7 gap-1.5" role="grid" aria-label={`Workouts in ${formatDate(month, "month")}`}>
            {days.map((d, i) => {
              if (!d) return <span key={`b${i}`} />;
              const ws = byDay.get(d) ?? [];
              const mins = sum(ws.map((w) => w.durationMin ?? 30));
              const bg = ws.length ? rampFor(mins) : null;
              const isToday = d === today;
              return (
                <button
                  key={d}
                  type="button"
                  role="gridcell"
                  onClick={() => setSelectedDay(d)}
                  aria-label={`${formatDateLong(d)}: ${ws.length ? `${ws.length} workout(s), ${mins} minutes` : "no workouts"}`}
                  className={cn(
                    "relative aspect-square rounded-[10px_12px_9px_13px] border-2 text-sm font-bold transition-transform hover:-translate-y-0.5",
                    isToday ? "border-ink ring-2 ring-coral ring-offset-1" : ws.length ? "border-ink" : "border-ink/20",
                    selectedDay === d && "-rotate-3 shadow-[2px_2px_0_var(--color-ink)]",
                    d > today && "opacity-40",
                  )}
                  style={{ background: bg ?? "#fffdf7" }}
                >
                  <span className="absolute left-1 top-0.5 text-[10px]">{Number(d.slice(8))}</span>
                  {ws.length > 0 && <span className="text-base md:text-lg" aria-hidden>{emojiFor(ws[0].type)}</span>}
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex items-center gap-2 text-xs text-ink-soft">
            <span>less</span>
            {RAMP.map((c) => <span key={c} className="h-4 w-6 rounded border border-ink/40" style={{ background: c }} />)}
            <span>more minutes</span>
            <span className="ml-auto">(sessions without a duration count as 30 min here)</span>
          </div>
        </Card>
        <Card alt tape="var(--color-sun)">
          {selectedDay ? (
            <>
              <p className="hand text-2xl">{formatDateLong(selectedDay)}</p>
              <ul className="mt-3 space-y-2">
                {(byDay.get(selectedDay) ?? []).map((w) => <WorkoutItem key={w.id} w={w} onDelete={async () => { await remove("workouts", [w.id]); toast("Workout removed", "info"); }} />)}
                {!(byDay.get(selectedDay) ?? []).length && <li className="text-ink-soft">No workout logged.</li>}
              </ul>
              {selectedDay <= today && (
                <button type="button" className="btn btn-sm btn-sun mt-4" onClick={() => setFormDate(selectedDay)}><Plus size={16} /> Add for this day</button>
              )}
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
              <Star size={40} />
              <p className="hand text-2xl">tap a day to see or add workouts</p>
            </div>
          )}
          {fs.byType.length > 0 && (
            <div className="mt-6 border-t-2 border-dashed border-ink/30 pt-4">
              <p className="font-bold">By activity</p>
              <ul className="mt-2 space-y-1.5">
                {fs.byType.slice(0, 6).map((t) => (
                  <li key={t.type} className="flex items-center gap-2 text-sm">
                    <span className="w-28 truncate">{emojiFor(t.type)} {t.type}</span>
                    <span className="h-3 rounded-full border border-ink bg-sun" style={{ width: `${(t.count / fs.byType[0].count) * 60}%` }} />
                    <span className="tabular font-bold">{t.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </div>

      {/* ─── Achievement wall ─── */}
      <SectionTitle kicker="earned from real records only" color="var(--color-coral-soft)">Achievement wall</SectionTitle>
      <div className="relative rounded-[24px_32px_26px_36px/32px_24px_36px_26px] border-[3px] border-ink bg-[#e9dcc3] p-5 shadow-[6px_6px_0_var(--color-ink)] md:p-8" style={{ backgroundImage: "radial-gradient(circle at 1px 1px, rgba(31,36,33,.12) 1px, transparent 0)", backgroundSize: "14px 14px" }}>
        <ul className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
          {list.map((b, i) => (
            <motion.li
              key={b.id}
              initial={{ opacity: 0, scale: 0.8, rotate: 0 }}
              whileInView={{ opacity: 1, scale: 1, rotate: ((i % 3) - 1) * 2 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.04, type: "spring" }}
              whileHover={{ rotate: 0, scale: 1.05 }}
              className={cn(
                "relative flex flex-col items-center rounded-2xl border-[2.5px] p-4 text-center",
                b.earned ? "border-ink bg-[#fffdf7] shadow-[3px_3px_0_var(--color-ink)]" : "border-dashed border-ink/50 bg-white/40 grayscale",
              )}
            >
              <span aria-hidden className="absolute -top-2 left-1/2 h-4 w-4 -translate-x-1/2 rounded-full border-2 border-ink" style={{ background: b.earned ? "var(--color-coral)" : "#cfc6b4" }} />
              <span className={cn("text-4xl", !b.earned && "opacity-40")} aria-hidden>{b.emoji}</span>
              <p className="display mt-2 font-extrabold leading-tight">{b.title}</p>
              <p className="text-xs text-ink-soft">{b.description}</p>
              <p className="mt-1 text-[11px] font-bold">{b.earned ? (b.earnedOn ? `✓ ${formatDate(b.earnedOn)}` : "✓ earned") : "locked"}</p>
              <span className="sr-only">{b.earned ? "Earned" : "Not yet earned"}</span>
            </motion.li>
          ))}
        </ul>
      </div>

      {/* ─── History ─── */}
      <SectionTitle kicker="newest first" color="var(--color-mint)">Exercise history</SectionTitle>
      {all.workouts.length === 0 ? (
        <EmptyState
          title="No workouts on record yet"
          body="Your history files don’t include any exercise sessions, so none are shown — HYGEIA won’t invent them. Log one manually or import a CSV/JSON export."
          illustration={<Dumbbells />}
          action={<button type="button" className="btn btn-sun" onClick={() => setFormDate(today)}>Log your first workout</button>}
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {[...all.workouts].reverse().map((w) => <WorkoutItem key={w.id} w={w} showDate onDelete={async () => { await remove("workouts", [w.id]); toast("Workout removed", "info"); }} />)}
        </ul>
      )}

      <div id="import-fitness" className="scroll-mt-24">
        <SectionTitle kicker="columns: date, type, duration, intensity, distance, calories, notes" color="var(--color-sun-soft)">Import workouts</SectionTitle>
        <Card>
          <ImportWorkflow lockCategory="fitness" />
        </Card>
      </div>

      <WorkoutForm date={formDate} onClose={() => setFormDate(null)} />
    </div>
  );
}

function WorkoutItem({ w, showDate, onDelete }: { w: Workout; showDate?: boolean; onDelete: () => void }) {
  return (
    <li className="sketch-soft flex items-start gap-3 bg-[#fffdf7] p-3">
      <span className="text-3xl" aria-hidden>{emojiFor(w.type)}</span>
      <div className="min-w-0 flex-1">
        <p className="font-extrabold">{w.type}{showDate && <span className="ml-2 text-sm font-semibold text-ink-soft">{formatDate(w.date)}</span>}</p>
        <p className="tabular text-sm text-ink-soft">
          {[w.durationMin && `${w.durationMin} min`, w.intensity, w.distanceKm && `${w.distanceKm} km`, w.calories && `${w.calories} kcal`].filter(Boolean).join(" · ") || "no details"}
        </p>
        {w.notes && <p className="mt-1 text-sm">✎ {w.notes}</p>}
        <SourceTag source={w.source} className="mt-1" />
      </div>
      {!w.readOnly && (
        <button type="button" className="text-xs font-bold text-coral-deep underline" onClick={onDelete}>delete</button>
      )}
    </li>
  );
}

function WorkoutForm({ date, onClose }: { date: string | null; onClose: () => void }) {
  const { upsert, toast, all } = useHealth();
  const [v, setV] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const open = date !== null;
  const val = (k: string) => v[k] ?? (k === "date" ? date ?? "" : "");
  const known = [...new Set(all.workouts.map((w) => w.type))];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = workoutSchema.safeParse({ date: val("date"), type: val("type"), durationMin: val("durationMin"), intensity: val("intensity"), distanceKm: val("distanceKm"), calories: val("calories"), notes: val("notes") });
    if (!parsed.success) return setErrors(issuesToMap(parsed.error.issues));
    const d = parsed.data;
    const dup = all.workouts.find((w) => w.date === d.date && w.type.toLowerCase() === d.type.toLowerCase() && (w.durationMin ?? null) === d.durationMin);
    if (dup && !window.confirm("An identical workout is already logged for that day. Add it again?")) return;
    const w: Workout = {
      id: uid("wk"),
      date: d.date,
      type: d.type,
      durationMin: d.durationMin,
      intensity: (d.intensity || null) as Intensity | null,
      distanceKm: d.distanceKm,
      calories: d.calories,
      notes: d.notes || null,
      source: { kind: "manual", label: "Manual entry" },
      createdAt: new Date().toISOString(),
    };
    await upsert("workouts", [w]);
    toast(`${w.type} logged for ${formatDate(w.date)}`);
    setV({});
    setErrors({});
    onClose();
  }

  const input = (k: string, label: string, type = "text", extra: Record<string, string> = {}) => (
    <div>
      <label className="label" htmlFor={`w-${k}`}>{label}</label>
      <input id={`w-${k}`} type={type} className="field" value={val(k)} onChange={(e) => setV((s) => ({ ...s, [k]: e.target.value }))} aria-invalid={!!errors[k]} {...extra} />
      {errors[k] && <p className="mt-1 text-xs font-bold text-coral-deep">{errors[k]}</p>}
    </div>
  );

  return (
    <Modal open={open} onClose={onClose} title="Log a workout" color="var(--color-sun-soft)">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid gap-3 sm:grid-cols-2">
          {input("date", "Date", "date", { max: todayISO() })}
          {input("type", "Activity", "text", { list: "workout-types", placeholder: "e.g. Brisk walk" })}
          <datalist id="workout-types">
            {[...known, "Walk", "Run", "Cycling", "Strength training", "Yoga", "Swimming", "HIIT"].map((t) => <option key={t} value={t} />)}
          </datalist>
          {input("durationMin", "Duration (min)", "number", { inputMode: "numeric" })}
          <div>
            <label className="label" htmlFor="w-intensity">Intensity</label>
            <select id="w-intensity" className="field" value={val("intensity")} onChange={(e) => setV((s) => ({ ...s, intensity: e.target.value }))}>
              <option value="">—</option>
              <option value="light">Light</option>
              <option value="moderate">Moderate</option>
              <option value="hard">Hard</option>
            </select>
          </div>
          {input("distanceKm", "Distance (km)", "number", { step: "0.01", inputMode: "decimal" })}
          {input("calories", "Calories (kcal)", "number", { inputMode: "numeric" })}
        </div>
        {input("notes", "Notes")}
        <button className="btn btn-primary">Save workout</button>
      </form>
    </Modal>
  );
}
