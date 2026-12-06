import type { HealthNote, SeedData } from "../../types/health.ts";
import { parseBodyMarkdown, parseWeightMarkdown } from "../parsers/body.ts";
import { parseFoodMarkdown } from "../parsers/food.ts";
import { parseMediMarkdown } from "../parsers/medi.ts";
import { parseLooseDate } from "../utils/dates.ts";

export interface SeedFile {
  name: string;
  content: string | null;
}

export interface SeedFiles {
  body: SeedFile;
  weight: SeedFile;
  food: SeedFile;
  medi: SeedFile;
}

const missing = (name: string, what: string) => ({
  file: `data/${name}`,
  message: `File not found — no historical ${what} loaded.`,
});

/** Pure: turns the historical Markdown files into read-only seed records. Never writes to them. */
export function buildSeed(files: SeedFiles): SeedData {
  const notices: SeedData["notices"] = [];
  const now = new Date().toISOString();
  const seed: SeedData = {
    generatedAt: now,
    files: [files.body, files.weight, files.food, files.medi].map((f) => ({ name: f.name, found: f.content !== null })),
    notices,
    weightEntries: [],
    targetWeightKg: null,
    measurements: [],
    bodyRules: [],
    dietPlans: [],
    rotation: [],
    dietPreferences: [],
    prescriptions: [],
    medications: [],
    notes: [],
    prescriptionChecklist: [],
    medicationQuestions: [],
    medicationSafety: [],
    medicationWeekly: [],
    medicationMeta: [],
  };
  const ro = <T,>(x: T): T => ({ ...x, readOnly: true });

  if (files.weight.content) {
    const src = { kind: "seed" as const, label: `data/${files.weight.name}` };
    const r = parseWeightMarkdown(files.weight.content, src);
    seed.weightEntries = r.weights.map(ro);
    seed.targetWeightKg = r.targetWeightKg;
    r.notices.forEach((m) => notices.push({ file: src.label, message: m }));
    r.skipped.forEach((s) => notices.push({ file: src.label, message: s.reason }));
    r.milestoneNotes.forEach((text, i) => {
      const d = parseLooseDate(text);
      if (!d.date) {
        seed.bodyRules.push(text);
        return;
      }
      seed.notes.push({
        id: `seed-weight-note-${i}`,
        date: d.date,
        category: "body",
        title: text.split(/:\s/)[0].slice(0, 60),
        body: text,
        kind: "milestone",
        source: src,
        createdAt: now,
        readOnly: true,
      });
    });
  } else notices.push(missing(files.weight.name, "weight data"));

  if (files.body.content) {
    const src = { kind: "seed" as const, label: `data/${files.body.name}` };
    const r = parseBodyMarkdown(files.body.content, src);
    seed.measurements = r.sessions.map(ro);
    seed.bodyRules = [...r.rules, ...seed.bodyRules];
    // Weight belongs in weight history; only take it from Body.md if weight.md had nothing for that date.
    const known = new Set(seed.weightEntries.map((w) => w.date));
    seed.weightEntries.push(...r.weights.filter((w) => !known.has(w.date)).map(ro));
    r.notices.forEach((m) => notices.push({ file: src.label, message: m }));
    r.skipped.forEach((s) => notices.push({ file: src.label, message: s.reason }));
  } else notices.push(missing(files.body.name, "body measurements"));

  if (files.food.content) {
    const src = { kind: "seed" as const, label: `data/${files.food.name}` };
    const r = parseFoodMarkdown(files.food.content, src);
    seed.dietPlans = r.plans.map(ro);
    seed.rotation = r.rotation;
    seed.dietPreferences = r.preferences;
    r.notices.forEach((m) => notices.push({ file: src.label, message: m }));
  } else notices.push(missing(files.food.name, "diet data"));

  if (files.medi.content) {
    const src = { kind: "seed" as const, label: `data/${files.medi.name}` };
    const r = parseMediMarkdown(files.medi.content, src);
    seed.prescriptions = r.prescriptions.map(ro);
    seed.medications = r.medications.map(ro);
    seed.prescriptionChecklist = r.checklist;
    seed.medicationQuestions = r.questions;
    seed.medicationSafety = r.safety;
    seed.medicationWeekly = r.weekly;
    seed.medicationMeta = r.meta;
    seed.notes.push(...r.notes.map(ro));
    r.notices.forEach((m) => notices.push({ file: src.label, message: m }));
  } else notices.push(missing(files.medi.name, "medication history"));

  // Invalidated measurement sessions are worth a visible timeline note.
  seed.measurements
    .filter((m) => m.status === "invalidated")
    .forEach((m, i) => {
      const note: HealthNote = {
        id: `seed-note-invalidated-${i}`,
        date: m.date,
        category: "body",
        title: "Measurement session invalidated by user",
        body: m.notes ?? "Kept for history; excluded from progress calculations.",
        kind: "note",
        source: m.source,
        createdAt: now,
        readOnly: true,
      };
      seed.notes.push(note);
    });

  return seed;
}
