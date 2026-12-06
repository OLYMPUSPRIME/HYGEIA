/* Import pipeline: detect → extract → compare with existing data. Pure (no DOM, no storage). */
import Papa from "papaparse";
import {
  MEASUREMENT_KEYS,
  type DietPlan,
  type ImportCategory,
  type MeasurementSession,
  type SourceRef,
  type WeightEntry,
  type Workout,
} from "../../types/health.ts";
import { bodyRowsToRecords, mapBodyField, parseBodyMarkdown, parseWeightMarkdown, type Skipped } from "../parsers/body.ts";
import { parseDietJson, parseFoodMarkdown } from "../parsers/food.ts";
import { workoutRowsToRecords } from "../parsers/fitness.ts";
import { normKey } from "../parsers/markdown.ts";

export type FileKind = "md" | "csv" | "json" | "pdf" | "image" | "unknown";

export function fileKind(name: string, mime = ""): FileKind {
  const n = name.toLowerCase();
  if (/\.(md|markdown|txt)$/.test(n) || mime === "text/markdown") return "md";
  if (/\.csv$/.test(n) || mime === "text/csv") return "csv";
  if (/\.json$/.test(n) || mime === "application/json") return "json";
  if (/\.pdf$/.test(n) || mime === "application/pdf") return "pdf";
  if (/\.(png|jpe?g)$/.test(n) || /^image\/(png|jpe?g)$/.test(mime)) return "image";
  return "unknown";
}

export interface Detection {
  category: ImportCategory | null;
  reason: string;
}

const FITNESS_KEYS = new Set(["type", "workout", "activity", "exercise", "duration", "durationmin", "minutes", "intensity", "distance", "distancekm"]);

export function detectCategory(name: string, kind: FileKind, text: string | null): Detection {
  const n = name.toLowerCase();
  if (kind === "pdf" || kind === "image") {
    if (/diet|meal|food|nutrition/.test(n)) return { category: "diet", reason: "Filename looks like a diet plan." };
    return { category: "prescription", reason: "PDFs and photos are treated as prescription documents." };
  }
  if (!text) return { category: null, reason: "Unsupported file type." };
  const t = text.toLowerCase();

  if (kind === "csv") {
    const header = Papa.parse<string[]>(text.split(/\r?\n/)[0] ?? "").data[0] ?? [];
    const keys = header.map((h) => normKey(String(h)));
    if (keys.some((k) => FITNESS_KEYS.has(k))) return { category: "fitness", reason: "CSV columns look like workouts (type / duration)." };
    if (header.some((h) => mapBodyField(String(h)) && mapBodyField(String(h)) !== "date" && mapBodyField(String(h)) !== "notes"))
      return { category: "body", reason: "CSV columns look like weight / body measurements." };
    return { category: null, reason: "Couldn’t recognise the CSV columns." };
  }
  if (kind === "json") {
    if (/"(weight_history|measurement_history|weightkg|weight_kg|waist|chest|hip)"/i.test(text)) return { category: "body", reason: "JSON contains weight / measurement fields." };
    if (/"(mealslots|meal_slots|planname|dailytargets|options)"/i.test(text)) return { category: "diet", reason: "JSON contains meal slots / plan targets." };
    if (/"(workouts?|activity|exercise|duration(min)?)"/i.test(text)) return { category: "fitness", reason: "JSON contains workout fields." };
    if (/"(medications?|prescriptions?)"/i.test(text)) return { category: "prescription", reason: "JSON contains medication fields." };
    return { category: null, reason: "Couldn’t recognise the JSON structure." };
  }
  // markdown / text
  if (/kcal/.test(t) && /(breakfast|lunch|dinner)/.test(t)) return { category: "diet", reason: "Mentions meals with kcal values." };
  if (/(measurement|circumference|waist|weight)/.test(t) && /\|/.test(t)) return { category: "body", reason: "Contains weight / measurement tables." };
  if (/(workout|exercise|training session)/.test(t)) return { category: "fitness", reason: "Mentions workouts." };
  if (/(prescription|\btab\b|\bcap\b|\bmg\b|dosage)/.test(t)) return { category: "prescription", reason: "Mentions prescriptions / doses." };
  return { category: null, reason: "Couldn’t tell what this file contains." };
}

/* ─── Extraction ─────────────────────────────────────────────── */

export type RowAction = "add" | "skip" | "replace" | "keep_both";

export interface Row<T> {
  record: T;
  status: "new" | "duplicate" | "conflict" | "new_version";
  note: string;
  existingId?: string;
  existingReadOnly?: boolean;
  action: RowAction;
}

export type Preview =
  | { category: "body"; weights: Row<WeightEntry>[]; sessions: Row<MeasurementSession>[]; skipped: Skipped[] }
  | { category: "diet"; plans: Row<DietPlan>[]; skipped: Skipped[] }
  | { category: "fitness"; workouts: Row<Workout>[]; skipped: Skipped[] };

export interface Existing {
  weightEntries: WeightEntry[];
  measurements: MeasurementSession[];
  dietPlans: (DietPlan & { readOnly?: boolean })[];
  workouts: Workout[];
}

function rowsFromCsv(text: string): Record<string, unknown>[] {
  const res = Papa.parse<Record<string, unknown>>(text, { header: true, skipEmptyLines: true, dynamicTyping: false });
  return res.data;
}

function rowsFromJson(text: string, ...keys: string[]): Record<string, unknown>[] {
  const data = JSON.parse(text) as unknown;
  if (Array.isArray(data)) return data as Record<string, unknown>[];
  for (const k of keys) {
    const v = (data as Record<string, unknown>)[k];
    if (Array.isArray(v)) return v as Record<string, unknown>[];
  }
  return [data as Record<string, unknown>];
}

const sameValues = (a: MeasurementSession, b: MeasurementSession) => MEASUREMENT_KEYS.every((k) => (a.values[k] ?? null) === (b.values[k] ?? null));

export function classifyBody(weights: WeightEntry[], sessions: MeasurementSession[], existing: Existing) {
  const wRows: Row<WeightEntry>[] = weights.map((w) => {
    const hit = existing.weightEntries.find((e) => e.date === w.date);
    if (!hit) return { record: w, status: "new", note: "New weigh-in", action: "add" };
    if (hit.weightKg === w.weightKg) return { record: w, status: "duplicate", note: `Already recorded (${hit.source.label})`, existingId: hit.id, existingReadOnly: hit.readOnly, action: "skip" };
    return {
      record: w,
      status: "conflict",
      note: `${hit.weightKg} kg already recorded for this date (${hit.source.label})`,
      existingId: hit.id,
      existingReadOnly: hit.readOnly,
      action: "skip",
    };
  });
  const sRows: Row<MeasurementSession>[] = sessions.map((s) => {
    const hit = existing.measurements.find((e) => e.date === s.date);
    if (!hit) return { record: s, status: "new", note: "New measurement session", action: "add" };
    if (sameValues(hit, s)) return { record: s, status: "duplicate", note: `Identical session exists (${hit.source.label})`, existingId: hit.id, existingReadOnly: hit.readOnly, action: "skip" };
    return { record: s, status: "conflict", note: `A different session exists for this date (${hit.source.label})`, existingId: hit.id, existingReadOnly: hit.readOnly, action: "skip" };
  });
  return { wRows, sRows };
}

export function classifyPlans(plans: DietPlan[], existing: Existing): Row<DietPlan>[] {
  const sig = (p: DietPlan) =>
    JSON.stringify([p.name.toLowerCase(), p.startDate, p.slots.map((s) => [s.key, s.options.map((o) => o.name.toLowerCase())])]);
  return plans.map((p) => {
    const same = existing.dietPlans.find((e) => sig(e) === sig(p));
    if (same) return { record: p, status: "duplicate", note: `Identical to existing plan “${same.name}”`, existingId: same.id, action: "skip" };
    const sameName = existing.dietPlans.find((e) => e.name.toLowerCase() === p.name.toLowerCase());
    if (sameName) return { record: p, status: "new_version", note: `Saved as a new version — “${sameName.name}” stays untouched`, action: "add" };
    return { record: p, status: "new", note: p.complete ? "New diet plan" : "New plan (no meal chart found)", action: "add" };
  });
}

export function classifyWorkouts(ws: Workout[], existing: Existing): Row<Workout>[] {
  return ws.map((w) => {
    const hit = existing.workouts.find((e) => e.date === w.date && e.type.toLowerCase() === w.type.toLowerCase() && (e.durationMin ?? null) === (w.durationMin ?? null));
    return hit
      ? { record: w, status: "duplicate", note: "Same date, type and duration already logged", existingId: hit.id, action: "skip" }
      : { record: w, status: "new", note: "New workout", action: "add" };
  });
}

export function buildPreview(category: Exclude<ImportCategory, "prescription">, kind: FileKind, text: string, source: SourceRef, existing: Existing): Preview {
  if (category === "body") {
    let weights: WeightEntry[] = [];
    let sessions: MeasurementSession[] = [];
    let skipped: Skipped[] = [];
    if (kind === "md") {
      const m = parseBodyMarkdown(text, source, "imp-body");
      const w = parseWeightMarkdown(text, source, "imp-weight");
      sessions = m.sessions;
      const seen = new Set(w.weights.map((x) => x.date));
      weights = [...w.weights, ...m.weights.filter((x) => !seen.has(x.date))];
      skipped = [...m.skipped, ...w.skipped];
    } else {
      const rows = kind === "csv" ? rowsFromCsv(text) : rowsFromJson(text, "weight_history", "measurement_history", "entries", "records", "data");
      const r = bodyRowsToRecords(rows, source, { idPrefix: "imp" });
      weights = r.weights;
      sessions = r.sessions;
      skipped = r.skipped;
    }
    const { wRows, sRows } = classifyBody(weights, sessions, existing);
    return { category, weights: wRows, sessions: sRows, skipped };
  }
  if (category === "diet") {
    const plans = kind === "json" ? parseDietJson(JSON.parse(text), source, "imp-plan") : parseFoodMarkdown(text, source, "imp-plan").plans;
    return { category, plans: classifyPlans(plans, existing), skipped: plans.length ? [] : [{ reason: "No diet plan sections were found.", raw: "" }] };
  }
  const rows = kind === "csv" ? rowsFromCsv(text) : rowsFromJson(text, "workouts", "records", "data", "entries");
  const r = workoutRowsToRecords(rows, source);
  return { category, workouts: classifyWorkouts(r.records, existing), skipped: r.skipped };
}
