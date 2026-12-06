import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePandocTables } from "../src/lib/parsers/markdown.ts";
import { daysFrom, medKey, parseMediMarkdown, slotsFrom } from "../src/lib/parsers/medi.ts";
import { medView, scheduleBySlot, weekdayOf } from "../src/lib/derive.ts";
import { parseLooseDate } from "../src/lib/utils/dates.ts";
import { dataFile } from "./helpers.ts";

const SRC = { kind: "seed" as const, label: "data/medi.md" };
const r = parseMediMarkdown(dataFile("medi.md").content, SRC);
const med = (start: string) => {
  const m = r.medications.find((x) => x.name.toLowerCase().startsWith(start.toLowerCase()));
  assert.ok(m, `medication ${start} exists`);
  return m;
};

test("pandoc multiline table: wrapped cells are joined per column", () => {
  const lines = [
    "  ---------------------------------",
    "  Medicine      Dose   Timing",
    "  ---------- ------- -------------",
    "  **Long          5 mg Afternoon,",
    "  Name**               after meal",
    "",
    "  Other        10 mg Night",
    "  ---------------------------------",
  ];
  const [t] = parsePandocTables(lines);
  assert.deepEqual(t.header, ["Medicine", "Dose", "Timing"]);
  assert.deepEqual(t.rows, [["Long Name", "5 mg", "Afternoon, after meal"], ["Other", "10 mg", "Night"]]);
});

test("dates: DD-Mon-YYYY", () => {
  assert.equal(parseLooseDate("06-Jul-2026").date, "2026-07-06");
  assert.equal(parseLooseDate("Prescription dated 24-Oct-2026").date, "2026-10-24");
});

test("identity, timing and weekday helpers", () => {
  assert.equal(medKey("Rosaday-5 (spelling as entered)"), "rosaday");
  assert.equal(medKey("Lipophage/orlistat 60 mg"), "lipophage");
  assert.deepEqual(slotsFrom("Morning and night"), ["morning", "evening"]);
  assert.deepEqual(slotsFrom("Weekly; user plans Monday"), []);
  assert.deepEqual(daysFrom("Sunday morning, after breakfast; weekly"), ["sun"]);
  assert.equal(weekdayOf("2026-12-06"), "sun");
});

test("latest reported plan → six active medicines, labelled honestly", () => {
  const active = r.medications.filter((m) => m.status === "active").map((m) => m.name).sort();
  assert.deepEqual(active, ["Evion L 5000", "Nexito", "Ondem-MD 4", "Roseday 5", "Uprise D3", "Wegovy (semaglutide) FlexTouch"]);
  const wegovy = med("Wegovy");
  assert.equal(wegovy.strength, "0.5 mg");
  assert.equal(wegovy.verification, "user_reported", "dose increase isn't in a written prescription");
  assert.deepEqual(wegovy.schedule, [{ slot: "morning", time: null, days: ["sun"] }]);
  assert.equal(wegovy.route, "Subcutaneous injection");
  assert.deepEqual(wegovy.doseLog?.map((d) => [d.date, d.dose]), [["2026-12-06", "0.5 mg"]]);
  const nexito = med("Nexito");
  assert.equal(nexito.verification, "user_reported");
  assert.equal(nexito.clinician, null, "prescriber not specified — not invented");
  assert.ok(nexito.notes?.includes("Do not stop Nexito abruptly"));
  assert.deepEqual(med("Evion").schedule, [{ slot: "afternoon", time: null }]);
  assert.equal(med("Evion").strength, null, "'As named' is not turned into a number");
  assert.equal(med("Evion").courseDays, 30);
});

test("Uprise D3: weekday from the user's plan, time of day from the prescription; conflicting course not used", () => {
  const u = med("Uprise");
  assert.deepEqual(u.schedule, [{ slot: "afternoon", time: null, days: ["mon"] }]);
  assert.equal(u.courseDays, null);
  assert.ok(u.flags?.some((f) => /4 weeks or 90 days/.test(f)));
});

test("SOS medicine is never scheduled", () => {
  const o = med("Ondem");
  assert.equal(o.asNeeded, true);
  assert.deepEqual(o.schedule, []);
});

test("older / unclear medicines are historical, never active", () => {
  for (const n of ["Lipophage", "L-carnitine", "Neurobion", "Stable and Fit", "Carnisure", "Glycomet"]) {
    const m = med(n);
    assert.equal(m.status, "historical", n);
    assert.equal(m.statusUnclear, true, n);
  }
  assert.equal(med("Glycomet").strength, null, "order quantity is not a dose");
  assert.equal(med("Stable and Fit").verification, "historical_unverified");
  assert.ok(med("Lipophage").history?.some((h) => /120 mg/.test(h.text)), "planned 120 mg kept as history, not as a dose");
  assert.ok(med("Neurobion").flags?.length, "wrapped question lines still match");
});

test("prescriptions, order and notes", () => {
  const jul = r.prescriptions.find((p) => p.date === "2026-07-06")!;
  const oct = r.prescriptions.find((p) => p.date === "2026-10-24")!;
  const order = r.prescriptions.find((p) => p.kind === "pharmacy_order")!;
  assert.equal(jul.clinician, "Dr. Prazwal Reddy Thudi");
  assert.equal(jul.items?.length, 6);
  assert.equal(jul.documentName, "medicines prescription July 2026.pdf");
  assert.equal(oct.items?.length, 5);
  assert.ok(oct.diagnoses?.includes("Morbid obesity"));
  assert.ok(oct.instructions?.some((x) => /retinal study/.test(x)));
  assert.equal(order.date, "2026-10-27");
  assert.ok(order.details?.includes("Glycomet 500 SR appears in the pharmacy order"));
  const later = r.notes.find((n) => /user-reported/i.test(n.title))!;
  assert.equal(later.date, null, "'after 24-Oct' is not the event date");
  assert.equal(later.dateLabel, "After 24 Oct 2026");
  assert.equal(r.notes.find((n) => /consultation/i.test(n.title))?.date, "2026-08-14");
  assert.equal(r.questions.length, 8);
  assert.equal(r.safety.length, 5);
  assert.ok(r.weekly[0].endsWith("remains active)"), "wrapped checklist items kept whole");
});

test("today's schedule: weekly medicines only on their day; course reminder is a caution, not a removal", () => {
  const sun = scheduleBySlot(r.medications, "2026-12-06");
  const mon = scheduleBySlot(r.medications, "2026-12-07");
  const names = (s: typeof sun) => Object.values(s).flat().map((x) => x.med.name.split(" ")[0]).sort();
  assert.deepEqual(names(sun), ["Evion", "Nexito", "Roseday", "Wegovy"]);
  assert.deepEqual(names(mon), ["Evion", "Nexito", "Roseday", "Uprise"]);
  const evion = medView(med("Evion"), "2026-12-06");
  assert.equal(evion.needsReview, false);
  assert.ok(evion.cautions.some((c) => /30-day course/.test(c)));
});
