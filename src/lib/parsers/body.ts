import {
  MEASUREMENT_KEYS,
  type MeasurementKey,
  type MeasurementSession,
  type Measurements,
  type SessionStatus,
  type SourceRef,
  type Verification,
  type WeightEntry,
} from "../../types/health.ts";
import { parseLooseDate } from "../utils/dates.ts";
import { parseNumber } from "../utils/misc.ts";
import {
  blockquotes,
  bullets,
  cleanInline,
  codeBlocks,
  normKey,
  numbered,
  parseSections,
  parseTables,
} from "./markdown.ts";

type BodyField = MeasurementKey | "weightKg" | "date" | "notes" | "status";

/** Header / key synonyms → field. Keys are normalised with normKey(). */
const FIELD_SYNONYMS: Record<string, BodyField> = {
  date: "date", dateperiod: "date", recordedat: "date", recordeddate: "date", day: "date",
  weight: "weightKg", weightkg: "weightKg", bodyweight: "weightKg",
  head: "headCm", headcm: "headCm",
  shoulder: "shoulderCm", shoulders: "shoulderCm", shouldercm: "shoulderCm",
  chest: "chestCm", chestcm: "chestCm",
  waist: "waistCm", waistcm: "waistCm",
  abdomen: "abdomenCm", abdomencm: "abdomenCm", belly: "abdomenCm", stomach: "abdomenCm",
  highhip: "highHipCm", highhips: "highHipCm", highhipcm: "highHipCm", upperhip: "highHipCm",
  hip: "hipCm", hips: "hipCm", hipcm: "hipCm",
  thigh: "thighCm", thighs: "thighCm", thighcm: "thighCm",
  waisttoknee: "waistToKneeCm", waisttokneecm: "waistToKneeCm",
  knee: "kneeCm", kneecm: "kneeCm",
  ankle: "ankleCm", anklecm: "ankleCm",
  notes: "notes", note: "notes", comment: "notes", comments: "notes", statuscontext: "notes", reason: "notes",
  status: "status",
};

export function mapBodyField(header: string): BodyField | null {
  return FIELD_SYNONYMS[normKey(header)] ?? null;
}

/** Plausible human ranges — anything outside is flagged by validation, never silently stored. */
export const BODY_RANGES: Record<MeasurementKey | "weightKg", [number, number]> = {
  weightKg: [25, 350],
  headCm: [40, 75],
  shoulderCm: [30, 200],
  chestCm: [60, 220],
  waistCm: [50, 230],
  abdomenCm: [50, 240],
  highHipCm: [55, 230],
  hipCm: [60, 240],
  thighCm: [30, 120],
  waistToKneeCm: [30, 90],
  kneeCm: [25, 80],
  ankleCm: [15, 50],
};

export interface Skipped {
  reason: string;
  raw: string;
}

const isSampleText = (s: string) => /\b(example|sample|demo|placeholder)\b/i.test(s);

function statusFrom(text: string): SessionStatus {
  if (/invalid|incorrect|wrong|exclude|superseded/i.test(text)) return "invalidated";
  if (/reliable|confirmed|valid\b|verified/i.test(text)) return "reliable";
  return "unverified";
}

function weightVerification(text: string, fallback: Verification): Verification {
  if (/invalid|incorrect/i.test(text)) return "invalidated";
  if (/superseded|corrected later|treat as superseded/i.test(text)) return "superseded";
  if (/confirmed|verified/i.test(text)) return "confirmed";
  return fallback;
}

/* ─── Generic rows (CSV, JSON, wide Markdown tables) ─────────────────────── */

export interface BodyRowsResult {
  weights: WeightEntry[];
  sessions: MeasurementSession[];
  skipped: Skipped[];
}

/**
 * Turn row objects into weight entries and/or measurement sessions.
 * Weight and circumference values are kept in separate histories, as the source data requires.
 */
export function bodyRowsToRecords(
  rows: Record<string, unknown>[],
  source: SourceRef,
  opts: { idPrefix?: string; defaultVerification?: Verification } = {},
): BodyRowsResult {
  const weights: WeightEntry[] = [];
  const sessions: MeasurementSession[] = [];
  const skipped: Skipped[] = [];
  const now = new Date().toISOString();
  const prefix = opts.idPrefix ?? "body";

  rows.forEach((row, i) => {
    const raw = JSON.stringify(row);
    if (isSampleText(raw)) {
      skipped.push({ reason: "Row is labelled as an example/sample — not personal data.", raw });
      return;
    }
    const values: Measurements = {};
    const methods: Partial<Record<MeasurementKey, string>> = {};
    let weight: number | null = null;
    let dateRaw: string | null = null;
    let notes = "";
    let statusText = "";

    const entries = Object.entries(row);
    // Nested { values: {...}, methods: {...} } (the shape used in Body.md's JSON block)
    const nestedValues = (row.values ?? row.measurements) as Record<string, unknown> | undefined;
    const nestedMethods = row.methods as Record<string, unknown> | undefined;
    if (nestedValues && typeof nestedValues === "object") entries.push(...Object.entries(nestedValues));

    for (const [k, v] of entries) {
      if (v !== null && typeof v === "object") continue;
      const field = mapBodyField(k);
      if (!field) continue;
      const text = v === null || v === undefined ? "" : cleanInline(String(v));
      if (field === "date") dateRaw = text;
      else if (field === "notes") notes = notes ? `${notes} · ${text}` : text;
      else if (field === "status") statusText = text;
      else if (field === "weightKg") weight = parseNumber(text);
      else {
        const n = parseNumber(text);
        if (n !== null) values[field] = n;
      }
    }
    if (nestedMethods && typeof nestedMethods === "object") {
      for (const [k, v] of Object.entries(nestedMethods)) {
        const field = mapBodyField(k);
        if (field && (MEASUREMENT_KEYS as readonly string[]).includes(field)) methods[field as MeasurementKey] = String(v);
      }
    }

    const d = parseLooseDate(dateRaw);
    if (!d.date) {
      skipped.push({ reason: `No usable date ("${dateRaw ?? "missing"}").`, raw });
      return;
    }
    // Implausible values are dropped and reported, never imported or "corrected".
    const outOfRange = (k: MeasurementKey | "weightKg", n: number) => n < BODY_RANGES[k][0] || n > BODY_RANGES[k][1];
    const reportedBefore = skipped.length;
    if (weight !== null && outOfRange("weightKg", weight)) {
      skipped.push({ reason: `${d.date}: weight ${weight} kg is outside ${BODY_RANGES.weightKg.join("–")} kg — not imported.`, raw });
      weight = null;
    }
    for (const k of MEASUREMENT_KEYS) {
      const n = values[k];
      if (n != null && outOfRange(k, n)) {
        skipped.push({ reason: `${d.date}: ${k.replace(/Cm$/, "")} ${n} cm is outside ${BODY_RANGES[k].join("–")} cm — not imported.`, raw });
        delete values[k];
      }
    }
    const hasMeasurements = MEASUREMENT_KEYS.some((k) => values[k] != null);
    if (weight === null && !hasMeasurements) {
      if (skipped.length === reportedBefore) skipped.push({ reason: "No numeric weight or measurement values.", raw });
      return;
    }
    const explicitExclude = row.include_in_progress_calculations === false || row.includeInProgress === false;
    const context = [statusText, notes].filter(Boolean).join(" · ");

    if (weight !== null) {
      const verification = weightVerification(context, opts.defaultVerification ?? "imported");
      weights.push({
        id: `${prefix}-w-${d.date}-${i}`,
        date: d.date,
        datePrecision: d.precision,
        weightKg: weight,
        notes: context || null,
        verification,
        includeInProgress: !explicitExclude && verification !== "superseded" && verification !== "invalidated",
        source,
        createdAt: now,
      });
    }
    if (hasMeasurements) {
      const status = statusText || notes ? statusFrom(context) : source.kind === "manual" ? "reliable" : "unverified";
      sessions.push({
        id: `${prefix}-m-${d.date}-${i}`,
        date: d.date,
        datePrecision: d.precision,
        unit: "cm",
        values,
        methods,
        status,
        includeInProgress: !explicitExclude && status !== "invalidated",
        notes: context || null,
        source,
        createdAt: now,
      });
    }
  });
  return { weights, sessions, skipped };
}

/* ─── Markdown: measurements (data/Body.md) ──────────────────────────────── */

export interface MeasurementParseResult {
  sessions: MeasurementSession[];
  weights: WeightEntry[];
  rules: string[];
  notices: string[];
  skipped: Skipped[];
}

const SESSION_HEADING = /^(.+?\d{4})\s*[—–-]+\s*(.+)$/;

export function parseBodyMarkdown(md: string, source: SourceRef, idPrefix = "seed-body"): MeasurementParseResult {
  const sections = parseSections(md);
  const lines = md.split(/\r?\n/);
  const notices = blockquotes(lines);
  const skipped: Skipped[] = [];
  let rules: string[] = [];

  for (const s of sections) {
    if (/rules?|protocol|how to measure/i.test(s.title)) rules = [...numbered(s.lines).map(cleanInline), ...bullets(s.lines)];
    if (/data quality|overview/i.test(s.title)) {
      const dq = s.lines.find((l) => /data quality/i.test(l));
      if (dq) notices.push(cleanInline(dq));
    }
  }

  // 1) Structured JSON block, when present, is the most reliable source.
  for (const block of codeBlocks(md, "json")) {
    try {
      const data = JSON.parse(block) as Record<string, unknown>;
      const history = (data.measurement_history ?? data.measurementHistory ?? data.sessions) as unknown;
      if (Array.isArray(history)) {
        const res = bodyRowsToRecords(history as Record<string, unknown>[], source, {
          idPrefix,
          defaultVerification: source.kind === "seed" ? "historical_unverified" : "imported",
        });
        return { sessions: res.sessions, weights: res.weights, rules, notices, skipped: res.skipped };
      }
    } catch {
      skipped.push({ reason: "A JSON block could not be parsed; falling back to tables.", raw: block.slice(0, 80) });
    }
  }

  // 2) One section per session: "### 17 August 2026 — Reliable" + a Measurement | Value table.
  const sessions: MeasurementSession[] = [];
  const weights: WeightEntry[] = [];
  const now = new Date().toISOString();
  sections.forEach((s, si) => {
    const hm = s.title.match(SESSION_HEADING);
    const d = parseLooseDate(hm ? hm[1] : s.title);
    if (!hm || !d.date || isSampleText(s.title)) return;
    const table = parseTables(s.lines).find((t) => t.header.length === 2 && /measure/i.test(t.header[0]));
    if (!table) return;
    const values: Measurements = {};
    for (const [k, v] of table.rows) {
      const f = mapBodyField(k ?? "");
      if (f && (MEASUREMENT_KEYS as readonly string[]).includes(f)) values[f as MeasurementKey] = parseNumber(v);
    }
    const methods: Partial<Record<MeasurementKey, string>> = {};
    for (const l of s.lines) {
      const m = l.match(/^\s*\*\*(.+?)\s+method:?\*\*:?\s*(.+)$/i);
      const f = m && mapBodyField(m[1]);
      if (m && f && (MEASUREMENT_KEYS as readonly string[]).includes(f)) methods[f as MeasurementKey] = cleanInline(m[2]).replace(/\.$/, "");
    }
    const statusLine = s.lines.find((l) => /\*\*status:?\*\*/i.test(l));
    const status = statusFrom(`${hm[2]} ${statusLine ?? ""}`);
    sessions.push({
      id: `${idPrefix}-m-${d.date}-${si}`,
      date: d.date,
      datePrecision: d.precision,
      unit: "cm",
      values,
      methods,
      status,
      includeInProgress: status !== "invalidated",
      notes: cleanInline(statusLine ?? hm[2]),
      source,
      createdAt: now,
    });
  });
  if (sessions.length) return { sessions, weights, rules, notices, skipped };

  // 3) Wide tables: Date | Head | Shoulder | … | Weight
  for (const table of parseTables(lines)) {
    const fields = table.header.map(mapBodyField);
    if (!fields.includes("date")) continue;
    const rows = table.rows.map((cells) => Object.fromEntries(table.header.map((h, i) => [h, cells[i] ?? ""])));
    const res = bodyRowsToRecords(rows, source, { idPrefix });
    sessions.push(...res.sessions);
    weights.push(...res.weights);
    skipped.push(...res.skipped);
  }
  return { sessions, weights, rules, notices, skipped };
}

/* ─── Markdown: weight history (data/weight.md) ──────────────────────────── */

export interface WeightParseResult {
  weights: WeightEntry[];
  targetWeightKg: number | null;
  milestoneNotes: string[];
  rules: string[];
  notices: string[];
  skipped: Skipped[];
}

export function parseWeightMarkdown(md: string, source: SourceRef, idPrefix = "seed-weight"): WeightParseResult {
  const sections = parseSections(md);
  const lines = md.split(/\r?\n/);
  const notices = blockquotes(lines);
  const skipped: Skipped[] = [];
  let targetWeightKg: number | null = null;
  let milestoneNotes: string[] = [];
  let rules: string[] = [];

  for (const s of sections) {
    if (/milestone|observation/i.test(s.title)) milestoneNotes = bullets(s.lines);
    if (/rules?/i.test(s.title)) rules = numbered(s.lines).map(cleanInline);
    for (const t of parseTables(s.lines)) {
      if (t.header.length !== 2) continue;
      for (const [k, v] of t.rows) {
        if (/target|goal/i.test(k ?? "")) targetWeightKg = parseNumber(v) ?? targetWeightKg;
      }
    }
  }

  let weights: WeightEntry[] = [];
  for (const block of codeBlocks(md, "json")) {
    try {
      const data = JSON.parse(block) as Record<string, unknown>;
      const history = (data.weight_history ?? data.weightHistory ?? data.entries) as unknown;
      if (data.target_weight_kg != null) targetWeightKg = parseNumber(data.target_weight_kg);
      if (Array.isArray(history)) {
        weights = bodyRowsToRecords(history as Record<string, unknown>[], source, {
          idPrefix,
          defaultVerification: source.kind === "seed" ? "confirmed" : "imported",
        }).weights;
        break;
      }
    } catch {
      skipped.push({ reason: "A JSON block could not be parsed; falling back to tables.", raw: block.slice(0, 80) });
    }
  }

  if (!weights.length) {
    // Tables with Date + Weight columns. Month tables repeat the log, so de-duplicate by date.
    for (const table of parseTables(lines)) {
      const fields = table.header.map(mapBodyField);
      if (!fields.includes("date") || !fields.includes("weightKg")) continue;
      const rows = table.rows.map((cells) => Object.fromEntries(table.header.map((h, i) => [h, cells[i] ?? ""])));
      const res = bodyRowsToRecords(rows, source, {
        idPrefix,
        defaultVerification: source.kind === "seed" ? "confirmed" : "imported",
      });
      weights.push(...res.weights);
      skipped.push(...res.skipped);
    }
  }

  const byDate = new Map<string, WeightEntry>();
  for (const w of weights) {
    const prev = byDate.get(w.date);
    if (prev && prev.weightKg !== w.weightKg) {
      skipped.push({ reason: `Conflicting values for ${w.date}: kept ${prev.weightKg} kg, skipped ${w.weightKg} kg.`, raw: w.date });
      continue;
    }
    if (!prev) byDate.set(w.date, w);
  }
  const unique = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  return { weights: unique, targetWeightKg, milestoneNotes, rules, notices, skipped };
}
