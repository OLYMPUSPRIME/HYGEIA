import type { Intensity, SourceRef, Workout } from "../../types/health.ts";
import { parseLooseDate } from "../utils/dates.ts";
import { parseNumber } from "../utils/misc.ts";
import { normKey } from "./markdown.ts";

const FIELDS: Record<string, keyof Workout> = {
  date: "date",
  day: "date",
  workoutdate: "date",
  type: "type",
  workout: "type",
  activity: "type",
  exercise: "type",
  workouttype: "type",
  duration: "durationMin",
  durationmin: "durationMin",
  durationminutes: "durationMin",
  minutes: "durationMin",
  mins: "durationMin",
  intensity: "intensity",
  effort: "intensity",
  distance: "distanceKm",
  distancekm: "distanceKm",
  km: "distanceKm",
  calories: "calories",
  kcal: "calories",
  caloriesburned: "calories",
  notes: "notes",
  note: "notes",
  comment: "notes",
};

function toIntensity(v: string): Intensity | null {
  const s = v.toLowerCase();
  if (/light|easy|low/.test(s)) return "light";
  if (/moderate|medium|mod/.test(s)) return "moderate";
  if (/hard|high|intense|vigorous/.test(s)) return "hard";
  return null;
}

export function workoutRowsToRecords(
  rows: Record<string, unknown>[],
  source: SourceRef,
): { records: Workout[]; skipped: { reason: string; raw: string }[] } {
  const records: Workout[] = [];
  const skipped: { reason: string; raw: string }[] = [];
  rows.forEach((row, i) => {
    const o: Partial<Record<keyof Workout, string>> = {};
    for (const [k, v] of Object.entries(row)) {
      const f = FIELDS[normKey(k)];
      if (f && v !== null && v !== undefined && String(v).trim()) o[f] = String(v).trim();
    }
    const raw = JSON.stringify(row);
    const d = parseLooseDate(o.date);
    if (!d.date || d.precision !== "day") {
      skipped.push({ reason: `Workout needs an exact date ("${o.date ?? "missing"}").`, raw });
      return;
    }
    if (!o.type) {
      skipped.push({ reason: "Workout type/activity is missing.", raw });
      return;
    }
    records.push({
      id: `wk-${d.date}-${i}-${Math.random().toString(36).slice(2, 7)}`,
      date: d.date,
      type: o.type,
      durationMin: parseNumber(o.durationMin),
      intensity: o.intensity ? toIntensity(o.intensity) : null,
      distanceKm: parseNumber(o.distanceKm),
      calories: parseNumber(o.calories),
      notes: o.notes ?? null,
      source,
      createdAt: new Date().toISOString(),
    });
  });
  return { records, skipped };
}
