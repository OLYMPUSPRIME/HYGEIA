import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_USER_DATA, type Medication } from "../src/types/health.ts";
import { badges, compareMeasurements, currentPlan, fitnessStats, historyEvents, medView, mergeData, weightStats } from "../src/lib/derive.ts";
import { buildPreview, detectCategory, fileKind } from "../src/lib/import/pipeline.ts";
import { dataFile, realSeed } from "./helpers.ts";

const TODAY = "2026-12-06";
const seed = realSeed();
const all = mergeData(seed, EMPTY_USER_DATA, TODAY);

test("weight stats come from the log, not the narrative", () => {
  const ws = weightStats(all.weightEntries, all.goalWeightKg);
  assert.equal(ws.start?.weightKg, 133);
  assert.equal(ws.current?.weightKg, 121.5);
  assert.equal(ws.change, -11.5);
  assert.equal(ws.remaining, 1.5);
  const ten = ws.milestones.find((m) => m.kgLost === 10);
  assert.equal(ten?.date, "2026-10-09", "first entry ≥10 kg below start (file narrative says 16 Nov)");
  assert.equal(ws.nextMilestone, 15);
});

test("measurement comparison skips invalidated sessions and mismatched methods", () => {
  const cmp = compareMeasurements(all.measurements);
  const waist = cmp.find((c) => c.key === "waistCm");
  assert.equal(waist?.startDate, "2026-08-17");
  assert.equal(waist?.currentDate, "2026-12-02");
  assert.equal(waist?.diff, -2);
  const shoulder = cmp.find((c) => c.key === "shoulderCm");
  assert.equal(shoulder?.comparable, false);
  assert.equal(shoulder?.diff, null);
  assert.ok(!cmp.some((c) => c.startDate === "2026-09-02" || c.currentDate === "2026-09-02"));
});

test("plans: nothing is current unless today is in range or the user says so", () => {
  assert.equal(currentPlan(all.dietPlans), null);
  const en = all.dietPlans.find((p) => /elevate now/i.test(p.name))!;
  assert.equal(en.status, "historical");
  const marked = mergeData(seed, { ...EMPTY_USER_DATA, preferences: { ...EMPTY_USER_DATA.preferences, currentPlanId: en.id } }, TODAY);
  assert.equal(currentPlan(marked.dietPlans)?.id, en.id);
  const inRange = mergeData(seed, EMPTY_USER_DATA, "2026-10-10");
  assert.equal(currentPlan(inRange.dietPlans)?.id, en.id);
});

test("medications: an 'active' record past its end date is flagged, not trusted", () => {
  const m = {
    id: "m1", name: "Example", status: "active", startDate: "2026-01-01", endDate: "2026-02-01", schedule: [],
    source: { kind: "user", label: "test" },
  } as unknown as Medication;
  const v = medView(m, TODAY);
  assert.ok(v.needsReview);
});

test("fitness: no workouts → zero stats and no fitness badges earned", () => {
  const fs = fitnessStats(all.workouts, TODAY);
  assert.equal(fs.total, 0);
  const ws = weightStats(all.weightEntries, all.goalWeightKg);
  const b = badges(all.workouts, fs, ws);
  assert.ok(b.filter((x) => x.category === "fitness").every((x) => !x.earned));
  assert.ok(b.find((x) => x.id === "lost10")?.earned);
  assert.ok(!b.find((x) => x.id === "goal")?.earned);
});

test("history: every event is dated and sourced", () => {
  const ev = historyEvents(all, weightStats(all.weightEntries, all.goalWeightKg));
  assert.ok(ev.length > 0);
  for (const e of ev) {
    assert.ok(e.date, `event "${e.title}" has a date`);
    assert.ok(e.source, `event "${e.title}" has a source`);
  }
});

test("import pipeline: detection and duplicate handling", () => {
  assert.equal(fileKind("scan.JPG"), "image");
  assert.equal(fileKind("plan.md"), "md");
  const csv = "date,weight_kg,waist_cm\n2026-12-02,121.5,115\n2026-12-05,122.0,\n2026-12-07,121.0,\n";
  assert.equal(detectCategory("weights.csv", "csv", csv).category, "body");
  const p = buildPreview("body", "csv", csv, { kind: "import", label: "weights.csv" }, all);
  if (p.category !== "body") throw new Error("expected body preview");
  const byDate = Object.fromEntries(p.weights.map((r) => [r.record.date, r]));
  assert.equal(byDate["2026-12-02"].status, "duplicate");
  assert.equal(byDate["2026-12-05"].status, "conflict", "different value on an existing date");
  assert.equal(byDate["2026-12-05"].action, "skip", "never overwrite by default");
  assert.equal(byDate["2026-12-07"].status, "new");
  assert.equal(p.sessions[0].status, "conflict");
});

test("import pipeline: re-importing food.md yields duplicates, not new plans", () => {
  const p = buildPreview("diet", "md", dataFile("food.md").content, { kind: "import", label: "food.md" }, all);
  if (p.category !== "diet") throw new Error("expected diet preview");
  assert.equal(p.plans.length, 4);
  assert.ok(p.plans.every((r) => r.status === "duplicate" && r.action === "skip"));
});
