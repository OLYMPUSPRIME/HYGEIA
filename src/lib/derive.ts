/* Pure derivations over merged seed + user data. No React, no I/O — easy to test. */
import {
  MEASUREMENT_KEYS,
  MEASUREMENT_LABELS,
  MED_TIME_SLOTS,
  WEEKDAYS,
  WEEKDAY_LABELS,
  type DietPlan,
  type HealthNote,
  type HistoryCategory,
  type MealLog,
  type MealOption,
  type MealSlotKey,
  type MeasurementKey,
  type MeasurementSession,
  type Medication,
  type MedTimeSlot,
  type Weekday,
  type PlanStatus,
  type Preferences,
  type Prescription,
  type RotationDay,
  type SeedData,
  type SourceNotice,
  type UserData,
  type WeightEntry,
  type Workout,
  type ImportEntry,
} from "../types/health.ts";
import { addDays, dateSortKey, daysBetween, formatDate, inRange, parseLooseDate, todayISO } from "./utils/dates.ts";
import { round, sum } from "./utils/misc.ts";

/* ─── Merge ─────────────────────────────────────────────────────────────── */

export interface PlanWithMeta extends DietPlan {
  status: PlanStatus;
  version: number;
  previousPlanId: string | null;
}

export interface AllData {
  weightEntries: WeightEntry[];
  measurements: MeasurementSession[];
  dietPlans: PlanWithMeta[];
  mealLogs: MealLog[];
  prescriptions: Prescription[];
  medications: Medication[];
  workouts: Workout[];
  notes: HealthNote[];
  imports: ImportEntry[];
  preferences: Preferences;
  goalWeightKg: number | null;
  goalSource: "user" | "source" | null;
  rotation: RotationDay[];
  dietPreferences: string[];
  bodyRules: string[];
  prescriptionChecklist: string[];
  medicationQuestions: string[];
  medicationSafety: string[];
  medicationWeekly: string[];
  medicationMeta: SeedData["medicationMeta"];
  notices: SourceNotice[];
  files: SeedData["files"];
}

const byDate = <T extends { date: string | null }>(a: T, b: T) => dateSortKey(a.date) - dateSortKey(b.date);

export function planStatus(plan: DietPlan, prefs: Preferences, today: string): PlanStatus {
  if (plan.archived || !plan.complete) return "archived";
  if (prefs.currentPlanId) return prefs.currentPlanId === plan.id ? "current" : "historical";
  return inRange(today, plan.startDate, plan.endDate) ? "current" : "historical";
}

export function mergeData(seed: SeedData, user: UserData, today = todayISO()): AllData {
  const plansRaw = [...seed.dietPlans, ...user.dietPlans].sort(
    (a, b) => dateSortKey(a.startDate) - dateSortKey(b.startDate) || a.createdAt.localeCompare(b.createdAt),
  );
  let prevComplete: string | null = null;
  const dietPlans: PlanWithMeta[] = plansRaw.map((p, i) => {
    const meta = {
      ...p,
      status: planStatus(p, user.preferences, today),
      version: i + 1,
      previousPlanId: p.complete ? prevComplete : null,
    };
    if (p.complete) prevComplete = p.id;
    return meta;
  });

  const goalUser = user.preferences.goalWeightKg;
  return {
    weightEntries: [...seed.weightEntries, ...user.weightEntries].sort(byDate),
    measurements: [...seed.measurements, ...user.measurements].sort(byDate),
    dietPlans,
    mealLogs: user.mealLogs,
    prescriptions: [...seed.prescriptions, ...user.prescriptions].sort(
      (a, b) => dateSortKey(a.date ?? a.referencedOn ?? null) - dateSortKey(b.date ?? b.referencedOn ?? null),
    ),
    medications: [...seed.medications, ...user.medications],
    workouts: [...user.workouts].sort(byDate),
    notes: [...seed.notes, ...user.notes],
    imports: [...user.imports].sort((a, b) => b.importedAt.localeCompare(a.importedAt)),
    preferences: user.preferences,
    goalWeightKg: goalUser ?? seed.targetWeightKg,
    goalSource: goalUser != null ? "user" : seed.targetWeightKg != null ? "source" : null,
    rotation: seed.rotation,
    dietPreferences: seed.dietPreferences,
    bodyRules: seed.bodyRules,
    prescriptionChecklist: seed.prescriptionChecklist,
    medicationQuestions: seed.medicationQuestions,
    medicationSafety: seed.medicationSafety,
    medicationWeekly: seed.medicationWeekly,
    medicationMeta: seed.medicationMeta,
    notices: seed.notices,
    files: seed.files,
  };
}

/* ─── Weight ────────────────────────────────────────────────────────────── */

export interface WeightMilestone {
  kgLost: number;
  date: string;
  weightKg: number;
}

export interface WeightStats {
  valid: WeightEntry[];
  excluded: WeightEntry[];
  start: WeightEntry | null;
  current: WeightEntry | null;
  lowest: WeightEntry | null;
  change: number | null; // current − start (negative = lost)
  pctChange: number | null;
  goal: number | null;
  remaining: number | null; // current − goal
  progressToGoal: number | null; // 0..100
  weekChange: number | null;
  monthChange: number | null;
  milestones: WeightMilestone[];
  nextMilestone: number | null;
}

/** Entry closest to (on or before) a reference date. */
function entryOnOrBefore(entries: WeightEntry[], date: string): WeightEntry | null {
  let hit: WeightEntry | null = null;
  for (const e of entries) if (e.date <= date) hit = e;
  return hit;
}

export function weightStats(entries: WeightEntry[], goal: number | null): WeightStats {
  const valid = entries.filter((e) => e.includeInProgress).sort(byDate);
  const excluded = entries.filter((e) => !e.includeInProgress);
  const start = valid[0] ?? null;
  const current = valid[valid.length - 1] ?? null;
  const lowest = valid.reduce<WeightEntry | null>((lo, e) => (!lo || e.weightKg < lo.weightKg ? e : lo), null);
  const change = start && current ? round(current.weightKg - start.weightKg, 2) : null;
  const pctChange = start && change !== null ? round((change / start.weightKg) * 100, 2) : null;
  const remaining = goal !== null && current ? round(current.weightKg - goal, 2) : null;
  let progressToGoal: number | null = null;
  if (goal !== null && start && current && start.weightKg !== goal) {
    progressToGoal = Math.max(0, Math.min(100, round(((start.weightKg - current.weightKg) / (start.weightKg - goal)) * 100, 1)));
  }
  const ref = (days: number) => {
    if (!current || current.datePrecision !== "day") return null;
    const before = entryOnOrBefore(valid.slice(0, -1), addDays(current.date, -days));
    return before ? round(current.weightKg - before.weightKg, 2) : null;
  };

  const milestones: WeightMilestone[] = [];
  let nextMilestone: number | null = null;
  if (start) {
    for (let kg = 5; kg <= 100; kg += 5) {
      const hit = valid.find((e) => start.weightKg - e.weightKg >= kg - 1e-9);
      if (hit) milestones.push({ kgLost: kg, date: hit.date, weightKg: hit.weightKg });
      else {
        nextMilestone = kg;
        break;
      }
    }
  }
  return {
    valid,
    excluded,
    start,
    current,
    lowest,
    change,
    pctChange,
    goal,
    remaining,
    progressToGoal,
    weekChange: ref(7),
    monthChange: ref(30),
    milestones,
    nextMilestone,
  };
}

/* ─── Measurements ──────────────────────────────────────────────────────── */

export interface MeasurementComparison {
  key: MeasurementKey;
  label: string;
  start: number | null;
  current: number | null;
  startDate: string | null;
  currentDate: string | null;
  startMethod: string | null;
  currentMethod: string | null;
  diff: number | null;
  pct: number | null;
  comparable: boolean;
  reason: string | null;
}

export function prettyMethod(m: string | null | undefined): string | null {
  return m ? m.replace(/_/g, " ").replace(/\b\w/, (c) => c.toUpperCase()) : null;
}

export function compareMeasurements(sessions: MeasurementSession[]): MeasurementComparison[] {
  const reliable = sessions.filter((s) => s.includeInProgress).sort(byDate);
  return MEASUREMENT_KEYS.map((key) => {
    const withKey = reliable.filter((s) => s.values[key] != null);
    const first = withKey[0];
    const last = withKey[withKey.length - 1];
    const base: MeasurementComparison = {
      key,
      label: MEASUREMENT_LABELS[key],
      start: first?.values[key] ?? null,
      current: last?.values[key] ?? null,
      startDate: first?.date ?? null,
      currentDate: last?.date ?? null,
      startMethod: first?.methods[key] ?? null,
      currentMethod: last?.methods[key] ?? null,
      diff: null,
      pct: null,
      comparable: false,
      reason: null,
    };
    if (!first) return { ...base, reason: "No reliable measurement recorded yet." };
    if (first === last) return { ...base, reason: "Only one reliable session so far." };
    if ((base.startMethod ?? "") !== (base.currentMethod ?? "")) {
      return {
        ...base,
        reason: `Not comparable — different methods (${prettyMethod(base.startMethod) ?? "unspecified"} vs ${prettyMethod(base.currentMethod) ?? "unspecified"}).`,
      };
    }
    const diff = round((base.current as number) - (base.start as number), 1);
    return { ...base, diff, pct: round((diff / (base.start as number)) * 100, 1), comparable: true };
  });
}

/* ─── Diet ──────────────────────────────────────────────────────────────── */

export function currentPlan(plans: PlanWithMeta[]): PlanWithMeta | null {
  return plans.find((p) => p.status === "current") ?? null;
}

export function latestCompletePlan(plans: PlanWithMeta[]): PlanWithMeta | null {
  return [...plans].reverse().find((p) => p.complete) ?? null;
}

export function planOptionCount(plan: DietPlan): number {
  return sum(plan.slots.map((s) => s.options.length));
}

export interface PlanDiff {
  targetChanges: { field: string; from: number | null; to: number | null }[];
  slotChanges: { slot: MealSlotKey; label: string; added: string[]; removed: string[] }[];
  slotsAdded: string[];
  slotsRemoved: string[];
}

export function diffPlans(prev: DietPlan, next: DietPlan): PlanDiff {
  const fields = ["calories", "protein", "carbs", "fat", "fibre", "waterL"] as const;
  const targetChanges = fields
    .filter((f) => prev.targets[f] !== next.targets[f])
    .map((f) => ({ field: f, from: prev.targets[f], to: next.targets[f] }));
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const prevKeys = new Set(prev.slots.map((s) => s.key));
  const nextKeys = new Set(next.slots.map((s) => s.key));
  const slotChanges = next.slots
    .filter((s) => prevKeys.has(s.key))
    .map((s) => {
      const before = prev.slots.find((x) => x.key === s.key)!;
      const b = new Set(before.options.map((o) => norm(o.name)));
      const a = new Set(s.options.map((o) => norm(o.name)));
      return {
        slot: s.key,
        label: s.label,
        added: s.options.filter((o) => !b.has(norm(o.name))).map((o) => o.name),
        removed: before.options.filter((o) => !a.has(norm(o.name))).map((o) => o.name),
      };
    })
    .filter((c) => c.added.length || c.removed.length);
  return {
    targetChanges,
    slotChanges,
    slotsAdded: next.slots.filter((s) => !prevKeys.has(s.key)).map((s) => s.label),
    slotsRemoved: prev.slots.filter((s) => !nextKeys.has(s.key)).map((s) => s.label),
  };
}

export interface DayTotals {
  planned: { calories: number; protein: number; carbs: number; fat: number; fibre: number };
  consumed: { calories: number; protein: number; carbs: number; fat: number; fibre: number };
  selectedCount: number;
  consumedCount: number;
}

export function dayTotals(plan: DietPlan, log: MealLog | undefined): DayTotals {
  const opts: { opt: MealOption; eaten: boolean }[] = [];
  for (const slot of plan.slots) {
    const id = log?.selections[slot.key];
    const opt = slot.options.find((o) => o.id === id);
    if (opt) opts.push({ opt, eaten: !!log?.consumed[slot.key] });
  }
  const tot = (list: MealOption[]) => ({
    calories: sum(list.map((o) => o.nutrition.calories)),
    protein: sum(list.map((o) => o.nutrition.protein)),
    carbs: sum(list.map((o) => o.nutrition.carbs)),
    fat: sum(list.map((o) => o.nutrition.fat)),
    fibre: sum(list.map((o) => o.nutrition.fibre)),
  });
  return {
    planned: tot(opts.map((x) => x.opt)),
    consumed: tot(opts.filter((x) => x.eaten).map((x) => x.opt)),
    selectedCount: opts.length,
    consumedCount: opts.filter((x) => x.eaten).length,
  };
}

export function rotationFor(date: string, rotation: RotationDay[]): string | null {
  const day = new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long" });
  return rotation.find((r) => r.day.toLowerCase() === day.toLowerCase())?.rotation ?? null;
}

/* ─── Medications ───────────────────────────────────────────────────────── */

export interface MedView extends Medication {
  /** Hard stop: kept off today's schedule until the record is updated */
  needsReview: boolean;
  reviewReason: string | null;
  /** Soft warnings: still scheduled (it's in the latest plan), but shown with a warning */
  cautions: string[];
}

/** Weekday of an ISO date (timezone-safe). */
export function weekdayOf(iso: string): Weekday {
  return WEEKDAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()];
}

/**
 * Status is whatever the record says — an "active" med past an explicit end date is flagged and not scheduled.
 * A stated course length that would already have run out (counted from the prescription date) only raises a caution:
 * the start date isn't known, and the latest plan may have extended it.
 */
export function medView(m: Medication, today = todayISO()): MedView {
  const cautions: string[] = [];
  if (m.status === "active" && m.courseDays && m.prescribedDate) {
    const runsOut = addDays(m.prescribedDate, m.courseDays);
    if (runsOut <= today)
      cautions.push(`The ${m.courseDays}-day course from the ${formatDate(m.prescribedDate)} prescription would have finished by ${formatDate(runsOut)} if started that day — confirm whether to continue.`);
  }
  if (m.status === "active" && m.verification === "user_reported") cautions.push("User-reported — not confirmed by a newer written prescription.");
  if (m.status === "active" && m.endDate && m.endDate < today) {
    return { ...m, cautions, needsReview: true, reviewReason: `End date ${formatDate(m.endDate)} has passed — review status.` };
  }
  if (m.status === "active" && m.startDate && m.startDate > today) {
    return { ...m, cautions, needsReview: true, reviewReason: `Starts on ${formatDate(m.startDate)}.` };
  }
  return { ...m, cautions, needsReview: false, reviewReason: null };
}

export function isScheduledToday(m: MedView): boolean {
  return m.status === "active" && !m.needsReview && !m.asNeeded;
}

/** "Sundays", "Mondays & Thursdays", or null for every day. */
export function daysLabel(days: Weekday[] | null | undefined): string | null {
  if (!days?.length) return null;
  return days.map((d) => `${WEEKDAY_LABELS[d]}s`).join(" & ");
}

export function scheduleBySlot(meds: Medication[], today = todayISO()): Record<MedTimeSlot, { med: MedView; time: string | null }[]> {
  const out = Object.fromEntries(MED_TIME_SLOTS.map((s) => [s, []])) as unknown as Record<
    MedTimeSlot,
    { med: MedView; time: string | null }[]
  >;
  for (const raw of meds) {
    const m = medView(raw, today);
    if (!isScheduledToday(m)) continue;
    const wd = weekdayOf(today);
    for (const e of m.schedule) if (!e.days?.length || e.days.includes(wd)) out[e.slot].push({ med: m, time: e.time });
  }
  return out;
}

export function nextMedication(meds: Medication[], now = new Date()): { med: MedView; slot: MedTimeSlot; time: string | null } | null {
  const slotHour: Record<MedTimeSlot, number> = { early_morning: 6, morning: 9, afternoon: 14, evening: 19, bedtime: 22 };
  const today = todayISO(now);
  const hour = now.getHours() + now.getMinutes() / 60;
  const items = Object.entries(scheduleBySlot(meds, today)).flatMap(([slot, list]) =>
    list.map((x) => {
      const t = x.time?.match(/^(\d{1,2}):(\d{2})/);
      return { ...x, slot: slot as MedTimeSlot, h: t ? +t[1] + +t[2] / 60 : slotHour[slot as MedTimeSlot] };
    }),
  );
  const upcoming = items.filter((x) => x.h >= hour).sort((a, b) => a.h - b.h)[0];
  return upcoming ? { med: upcoming.med, slot: upcoming.slot, time: upcoming.time } : null;
}

/* ─── Fitness ───────────────────────────────────────────────────────────── */

export interface FitnessStats {
  total: number;
  totalMinutes: number;
  last30: number;
  activeDays30: number;
  currentStreak: number;
  longestStreak: number;
  weeksActive: number;
  consistencyPct: number | null; // active weeks / weeks since first workout
  byType: { type: string; count: number }[];
  lastWorkout: Workout | null;
}

export function fitnessStats(workouts: Workout[], today = todayISO()): FitnessStats {
  const days = [...new Set(workouts.map((w) => w.date))].sort();
  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of days) {
    run = prev && daysBetween(prev, d) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }
  let current = 0;
  const set = new Set(days);
  let cursor = set.has(today) ? today : addDays(today, -1);
  while (set.has(cursor)) {
    current++;
    cursor = addDays(cursor, -1);
  }
  const since30 = addDays(today, -29);
  const recent = workouts.filter((w) => w.date >= since30 && w.date <= today);
  const weekKey = (d: string) => {
    const dt = new Date(`${d}T12:00:00`);
    const monday = new Date(dt);
    monday.setDate(dt.getDate() - ((dt.getDay() + 6) % 7));
    return todayISO(monday);
  };
  const weeks = new Set(days.map(weekKey));
  const totalWeeks = days.length ? Math.max(1, Math.floor(daysBetween(weekKey(days[0]), weekKey(today)) / 7) + 1) : 0;
  const types = new Map<string, number>();
  workouts.forEach((w) => types.set(w.type, (types.get(w.type) ?? 0) + 1));
  return {
    total: workouts.length,
    totalMinutes: sum(workouts.map((w) => w.durationMin)),
    last30: recent.length,
    activeDays30: new Set(recent.map((w) => w.date)).size,
    currentStreak: current,
    longestStreak: longest,
    weeksActive: weeks.size,
    consistencyPct: totalWeeks ? round((weeks.size / totalWeeks) * 100, 0) : null,
    byType: [...types.entries()].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count),
    lastWorkout: workouts[workouts.length - 1] ?? null,
  };
}

export interface Badge {
  id: string;
  title: string;
  description: string;
  earned: boolean;
  earnedOn: string | null;
  emoji: string;
  category: "fitness" | "body";
}

export function badges(workouts: Workout[], fs: FitnessStats, ws: WeightStats): Badge[] {
  const sorted = [...workouts].sort(byDate);
  const nth = (n: number) => sorted[n - 1]?.date ?? null;
  const minutes = (() => {
    let acc = 0;
    for (const w of sorted) {
      acc += w.durationMin ?? 0;
      if (acc >= 600) return w.date;
    }
    return null;
  })();
  const list: Badge[] = [
    { id: "first", title: "First Step", description: "Log your first workout", emoji: "👟", earned: !!nth(1), earnedOn: nth(1), category: "fitness" },
    { id: "ten", title: "Perfect Ten", description: "Log 10 workouts", emoji: "🔟", earned: !!nth(10), earnedOn: nth(10), category: "fitness" },
    { id: "twentyfive", title: "Quarter Century", description: "Log 25 workouts", emoji: "🏅", earned: !!nth(25), earnedOn: nth(25), category: "fitness" },
    { id: "streak3", title: "On a Roll", description: "3-day workout streak", emoji: "🔥", earned: fs.longestStreak >= 3, earnedOn: null, category: "fitness" },
    { id: "streak7", title: "Full Week", description: "7-day workout streak", emoji: "🌈", earned: fs.longestStreak >= 7, earnedOn: null, category: "fitness" },
    { id: "tenhours", title: "Ten Hours Strong", description: "600 total minutes moved", emoji: "⏱️", earned: !!minutes, earnedOn: minutes, category: "fitness" },
  ];
  for (const kg of [5, 10, 15, 20]) {
    const m = ws.milestones.find((x) => x.kgLost === kg);
    list.push({
      id: `lost${kg}`,
      title: `${kg} kg Down`,
      description: `Lose ${kg} kg from your starting weight`,
      emoji: kg >= 15 ? "🏆" : kg >= 10 ? "🥇" : "⭐",
      earned: !!m,
      earnedOn: m?.date ?? null,
      category: "body",
    });
  }
  if (ws.goal !== null) {
    const hit = ws.valid.find((e) => e.weightKg <= (ws.goal as number));
    list.push({
      id: "goal",
      title: "Goal Reached",
      description: `Reach ${ws.goal} kg`,
      emoji: "🎯",
      earned: !!hit,
      earnedOn: hit?.date ?? null,
      category: "body",
    });
  }
  return list;
}

/* ─── History timeline ──────────────────────────────────────────────────── */

export interface HistoryEvent {
  id: string;
  date: string | null;
  dateLabel: string;
  category: HistoryCategory;
  title: string;
  body: string;
  source: string;
  tone?: "milestone" | "warning" | "normal";
  href?: string;
}

export function historyEvents(all: AllData, ws: WeightStats): HistoryEvent[] {
  const ev: HistoryEvent[] = [];
  const dl = (d: string | null, p?: string) => formatDate(d, p as never);

  if (ws.start) {
    ev.push({
      id: "h-weight-start",
      date: ws.start.date,
      dateLabel: dl(ws.start.date, ws.start.datePrecision),
      category: "body",
      title: `Starting weight: ${ws.start.weightKg} kg`,
      body: "First recorded weigh-in used for progress calculations.",
      source: ws.start.source.label,
      tone: "milestone",
      href: "/body",
    });
  }
  for (const m of ws.milestones) {
    ev.push({
      id: `h-milestone-${m.kgLost}`,
      date: m.date,
      dateLabel: dl(m.date),
      category: "body",
      title: `${m.kgLost} kg milestone reached`,
      body: `Recorded ${m.weightKg} kg — first entry at least ${m.kgLost} kg below the starting weight (computed from the weight log).`,
      source: "Computed from weight history",
      tone: "milestone",
      href: "/body",
    });
  }
  if (ws.current && ws.current !== ws.start) {
    ev.push({
      id: "h-weight-latest",
      date: ws.current.date,
      dateLabel: dl(ws.current.date, ws.current.datePrecision),
      category: "body",
      title: `Latest weight: ${ws.current.weightKg} kg`,
      body: ws.change !== null ? `${ws.change > 0 ? "+" : ""}${ws.change} kg since start.` : "",
      source: ws.current.source.label,
      href: "/body",
    });
  }
  // user-added weigh-ins (seed weigh-ins are summarised above to keep the timeline readable)
  for (const w of all.weightEntries.filter((x) => x.source.kind !== "seed")) {
    if (w === ws.current) continue;
    ev.push({
      id: `h-w-${w.id}`,
      date: w.date,
      dateLabel: dl(w.date, w.datePrecision),
      category: "body",
      title: `Weigh-in: ${w.weightKg} kg`,
      body: w.notes ?? "",
      source: w.source.label,
      href: "/body",
    });
  }
  for (const m of all.measurements) {
    const n = MEASUREMENT_KEYS.filter((k) => m.values[k] != null).length;
    ev.push({
      id: `h-m-${m.id}`,
      date: m.date,
      dateLabel: dl(m.date, m.datePrecision),
      category: "body",
      title: m.status === "invalidated" ? "Measurement session (invalidated)" : "Body measurements recorded",
      body: `${n} measurements · ${m.status === "invalidated" ? "excluded from progress" : m.status}${m.notes && m.status === "invalidated" ? ` — ${m.notes}` : ""}`,
      source: m.source.label,
      tone: m.status === "invalidated" ? "warning" : "normal",
      href: "/body",
    });
  }
  for (const p of all.dietPlans) {
    ev.push({
      id: `h-p-${p.id}`,
      date: p.startDate,
      dateLabel: p.startDate ? `${dl(p.startDate)}${p.endDate ? ` → ${dl(p.endDate)}` : ""}` : p.dateLabel,
      category: "diet",
      title: p.complete ? `Diet plan v${p.version}: ${p.name}` : `Diet note: ${p.name}`,
      body: p.complete
        ? `${p.targets.calories ?? "?"} kcal · ${p.targets.protein ?? "?"} g protein · ${planOptionCount(p)} meal options${p.coach ? ` · ${p.coach}` : ""}`
        : p.notes.slice(0, 2).join(" "),
      source: p.sourceDocument ? `${p.source.label} (${p.sourceDocument})` : p.source.label,
      href: `/diet/${encodeURIComponent(p.id)}`,
    });
  }
  for (const rx of all.prescriptions) {
    ev.push({
      id: `h-rx-${rx.id}`,
      date: rx.date ?? rx.referencedOn ?? null,
      dateLabel: rx.date ? dl(rx.date) : rx.dateLabel,
      category: "medication",
      title: rx.kind === "pharmacy_order" ? rx.title : `${rx.title}${rx.clinician ? ` — ${rx.clinician}` : ""}`,
      body: [rx.items?.length ? `${rx.kind === "pharmacy_order" ? "Ordered" : "Listed"}: ${rx.items.map((i) => i.name).join(", ")}.` : "", rx.details ?? ""].filter(Boolean).join(" "),
      source: rx.documentName ?? rx.source.label,
      tone: rx.verification === "unknown" ? "warning" : "normal",
      href: "/medications",
    });
  }
  for (const m of all.medications) {
    for (const d of m.doseLog ?? []) {
      ev.push({
        id: `h-dose-${m.id}-${d.date}`,
        date: d.date,
        dateLabel: dl(d.date),
        category: "medication",
        title: `${m.name}${d.dose ? ` ${d.dose}` : ""} taken`,
        body: [d.timing, d.note].filter(Boolean).join(" — "),
        source: m.source.label,
        href: "/medications",
      });
    }
    // Seed medicines are already covered by their prescription / note events.
    if (m.source.kind === "seed") continue;
    ev.push({
      id: `h-med-${m.id}`,
      date: m.startDate ?? m.prescribedDate,
      dateLabel: m.startDate ? dl(m.startDate) : "Start date unavailable",
      category: "medication",
      title: `${m.name}${m.strength ? ` ${m.strength}` : ""} — ${m.status}`,
      body: [m.dosage, m.frequency].filter(Boolean).join(" · "),
      source: m.prescriptionSource ?? m.source.label,
      href: "/medications",
    });
  }
  for (const w of all.workouts) {
    ev.push({
      id: `h-wk-${w.id}`,
      date: w.date,
      dateLabel: dl(w.date),
      category: "fitness",
      title: `${w.type}${w.durationMin ? ` · ${w.durationMin} min` : ""}`,
      body: w.notes ?? "",
      source: w.source.label,
      href: "/fitness",
    });
  }
  for (const n of all.notes) {
    ev.push({
      id: `h-n-${n.id}`,
      // "After 24 Oct 2026"-style labels: place the event at that date, keep the label as written
      date: n.date ?? parseLooseDate(n.dateLabel ?? "").date,
      dateLabel: n.date ? dl(n.date) : n.dateLabel ?? "Date unknown",
      category: n.category,
      title: n.title,
      body: n.body,
      source: n.source.label,
      tone: n.kind === "milestone" ? "milestone" : "normal",
    });
  }
  return ev.sort((a, b) => dateSortKey(b.date) - dateSortKey(a.date));
}
