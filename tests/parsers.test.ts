import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { splitRow, parseTables } from "../src/lib/parsers/markdown.ts";
import { parseLooseDate, isISODay } from "../src/lib/utils/dates.ts";
import { bodyRowsToRecords, mapBodyField } from "../src/lib/parsers/body.ts";
import { parseOptionLine } from "../src/lib/parsers/food.ts";
import { extractPrescription } from "../src/lib/parsers/prescriptionText.ts";
import { workoutRowsToRecords } from "../src/lib/parsers/fitness.ts";
import { realSeed } from "./helpers.ts";

const SRC = { kind: "import" as const, label: "test" };

test("markdown: a pipe inside parentheses does not split a cell", () => {
  assert.deepEqual(splitRow("| a | b (x | y) | c |"), ["a", "b (x | y)", "c"]);
  const [t] = parseTables(["| Date | Weight |", "|---|---|", "| 2026-08-01 | 133 |"]);
  assert.equal(t.rows.length, 1);
});

test("dates: loose formats parse to ISO, timezone-safe", () => {
  assert.equal(parseLooseDate("2026-08-17")?.date, "2026-08-17");
  assert.equal(parseLooseDate("17 August 2026")?.date, "2026-08-17");
  assert.equal(isISODay("2026-12-06"), true);
  assert.equal(isISODay("2026-02-30"), false);
});

test("body: field synonyms and range validation", () => {
  assert.equal(mapBodyField("Waist (cm)"), "waistCm");
  assert.equal(mapBodyField("weight_kg"), "weightKg");
  const r = bodyRowsToRecords(
    [
      { date: "2026-12-06", weight_kg: "121.2", waist_cm: "114" },
      { date: "2026-12-07", weight_kg: "9999" },
      { date: "not a date", weight_kg: "120" },
    ],
    SRC,
    { idPrefix: "t" },
  );
  assert.equal(r.weights.length, 1);
  assert.equal(r.weights[0].weightKg, 121.2);
  assert.equal(r.sessions[0].values.waistCm, 114);
  assert.equal(r.skipped.length, 2, "out-of-range weight and bad date are skipped, not guessed");
});

test("food: option line nutrition parsing", () => {
  const o = parseOptionLine("1. Moong dal chilla (2) + mint chutney — 320 kcal; 18 g protein; 40 g carbs; 9 g fat", "breakfast", 1, "p");
  assert.ok(o);
  assert.equal(o.nutrition.calories, 320);
  assert.equal(o.nutrition.protein, 18);
});

test("prescription OCR text: schedule only from explicit timing", () => {
  const ex = extractPrescription("Dr. A Rao\nDate: 12/11/2026\nTab. Examplol 25 mg 1-0-1 after food x 30 days\nCap. Placebin 10 mg once daily");
  assert.equal(ex.candidates.length, 2);
  const [a, b] = ex.candidates;
  assert.equal(a.strength?.replace(/\s/g, ""), "25mg");
  assert.deepEqual(a.schedule.map((s) => s.slot).sort(), ["evening", "morning"]);
  assert.deepEqual(b.schedule, [], "'once daily' has no time of day, so no slot is invented");
});

test("fitness rows: no data → no workouts", () => {
  assert.equal(workoutRowsToRecords([], SRC).records.length, 0);
  const r = workoutRowsToRecords([{ date: "2026-12-01", type: "Walk", duration: "35" }], SRC);
  assert.equal(r.records[0].durationMin, 35);
});

test("seed: real data files parse faithfully", () => {
  const s = realSeed();
  // weight.md
  assert.equal(s.weightEntries.length, 46);
  assert.equal(s.weightEntries[0].date, "2026-08-01");
  assert.equal(s.weightEntries[0].weightKg, 133);
  assert.equal(s.weightEntries.at(-1)?.date, "2026-12-05");
  assert.equal(s.weightEntries.at(-1)?.weightKg, 121.5);
  assert.equal(s.targetWeightKg, 120);
  // Body.md: three sessions, the 2 Sept one invalidated by the user
  assert.equal(s.measurements.length, 3);
  const inv = s.measurements.find((m) => m.date === "2026-09-02");
  assert.equal(inv?.status, "invalidated");
  assert.equal(inv?.includeInProgress, false);
  assert.equal(s.measurements.find((m) => m.date === "2026-12-02")?.methods.shoulderCm, "front_only");
  // food.md
  assert.equal(s.dietPlans.length, 4);
  const en = s.dietPlans.find((p) => /elevate now/i.test(p.name));
  assert.ok(en?.complete);
  assert.equal(en.targets.calories, 1600);
  assert.equal(en.targets.protein, 83);
  assert.equal(en.slots.length, 6);
  assert.equal(en.slots.reduce((n, sl) => n + sl.options.length, 0), 29);
  assert.equal(s.dietPlans.filter((p) => !p.complete).length, 3, "notes-only entries are not turned into meal charts");
  // medi.md: details are covered in medi.test.ts
  assert.equal(s.medications.length, 12);
  assert.equal(s.prescriptions.length, 3);
});

test("seed: building never modifies the source Markdown", () => {
  const dir = new URL("../data/", import.meta.url);
  const hash = () =>
    readdirSync(dir)
      .filter((f) => f.endsWith(".md"))
      .map((f) => f + ":" + createHash("sha256").update(readFileSync(new URL(f, dir))).digest("hex"))
      .join("|");
  const before = hash();
  realSeed();
  assert.equal(hash(), before);
});
