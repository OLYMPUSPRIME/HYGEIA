/**
 * data/medi.md → prescriptions, medications, notes.
 *
 * Reads the structure of the file (section headings, Pandoc or pipe tables,
 * `**Field:** value` lines), not hard-coded medicine names, so later edits
 * of the same document keep working. Rules:
 *  - one medication record per medicine; every mention (prescriptions,
 *    pharmacy order, inventory, user reports) becomes a line in its history;
 *  - only the "latest reported plan" makes a medicine active, and user-reported
 *    changes are labelled `user_reported`, never "confirmed";
 *  - schedule slots / weekdays only come from timing text that states them;
 *  - SOS medicines are never put in a time slot;
 *  - nothing is inferred: missing doses stay null (shown as "verify original
 *    prescription").
 */
import type {
  HealthNote,
  MedDose,
  MedHistoryEntry,
  MedScheduleEntry,
  MedTimeSlot,
  Medication,
  Prescription,
  SourceRef,
  Verification,
  Weekday,
} from "../../types/health.ts";
import { formatDate, parseLooseDate } from "../utils/dates.ts";
import { slugify } from "../utils/misc.ts";
import {
  blockquotes,
  cleanInline,
  normKey,
  parsePandocTables,
  parseSections,
  parseTables,
  withoutPandocTables,
  type MdSection,
} from "./markdown.ts";

export interface MediParseResult {
  prescriptions: Prescription[];
  medications: Medication[];
  notes: HealthNote[];
  notices: string[];
  checklist: string[];
  questions: string[];
  safety: string[];
  weekly: string[];
  meta: { label: string; value: string }[];
}

interface Table {
  header: string[];
  rows: string[][];
}

/* ─── small helpers ─────────────────────────────────────────────────────── */

const NOT_AVAILABLE = /^(not available|n\/a|na|unknown|none|—|-|)$/i;

/** All tables in a block of lines, Pandoc first, then pipe tables. */
function tablesIn(lines: string[]): Table[] {
  return [...parsePandocTables(lines), ...parseTables(lines).map((t) => ({ header: t.header, rows: t.rows.map((r) => r.map(cleanInline)) }))];
}

function col(t: Table, ...names: string[]): number {
  const h = t.header.map(normKey);
  for (const n of names) {
    const i = h.findIndex((x) => x.startsWith(n) || x.includes(n));
    if (i >= 0) return i;
  }
  return -1;
}

const at = (row: string[], i: number) => (i >= 0 ? (row[i] ?? "").trim() : "");

/** Raw paragraphs (markup kept), split at Pandoc hard line breaks; tables, lists, headings and quotes excluded. */
function rawBlocks(lines: string[]): string[] {
  const out: string[] = [];
  let buf: string[] = [];
  const flush = () => {
    if (buf.length) out.push(...buf.join("\n").split(/\\\n/).map((x) => x.replace(/\s+/g, " ").trim()));
    buf = [];
  };
  let inList = false;
  for (const l of withoutPandocTables(lines)) {
    const item = /^\s*([-*+]|\d+[.)])\s/.test(l);
    if (item) inList = true;
    else if (!l.trim()) inList = false;
    // list items and their indented continuation lines are not paragraphs
    if (item || (inList && /^\s+\S/.test(l)) || !l.trim() || /^\s*(\||#|>)/.test(l) || /^\s*-{3,}\s*$/.test(l)) flush();
    else buf.push(l);
  }
  flush();
  return out.filter(Boolean);
}

/** `**Key:** value` blocks → fields; anything else → plain paragraphs. */
function fieldsAndParagraphs(lines: string[]) {
  const fields: Record<string, string> = {};
  const labels: Record<string, string> = {};
  const paras: string[] = [];
  for (const b of rawBlocks(lines)) {
    const m = b.match(/^\*\*([^*]+?):?\*\*:?\s*([\s\S]*)$/);
    if (m && m[1].length < 80) {
      fields[normKey(m[1])] = m[2].trim();
      labels[normKey(m[1])] = m[1].replace(/:$/, "").trim();
    } else paras.push(cleanInline(b));
  }
  /** Fields not in `used`, as "Label: value" sentences. */
  const rest = (...used: string[]) =>
    Object.keys(fields)
      .filter((k) => !used.some((u) => k.startsWith(u)))
      .map((k) => `${labels[k]}: ${cleanInline(fields[k])}`);
  return { fields, paras, rest };
}

const field = (fields: Record<string, string>, ...keys: string[]) => {
  for (const k of keys) {
    const hit = Object.entries(fields).find(([key]) => key.startsWith(k));
    if (hit) return cleanInline(hit[1]);
  }
  return null;
};

/** "- a - b - c" written on one line (Pandoc reflowed list) → ["a", "b", "c"] */
function inlineList(text: string): string[] {
  return cleanInline(text)
    .split(/(?:^|\s)-\s+(?=["A-Z])/)
    .map((x) => x.trim())
    .filter(Boolean);
}

/** List items, joining wrapped continuation lines (Pandoc wraps long items). */
function listItems(lines: string[], ordered: boolean): string[] {
  const start = ordered ? /^\s*\d+[.)]\s+/ : /^\s*[-*+]\s+/;
  const out: string[] = [];
  let cur: string | null = null;
  const flush = () => {
    if (cur !== null) out.push(cleanInline(cur));
    cur = null;
  };
  for (const l of lines) {
    if (start.test(l)) {
      flush();
      cur = l.replace(start, "");
    } else if (cur !== null && l.trim() && /^\s+/.test(l) && !/^\s*([-*+]|\d+[.)])\s+/.test(l)) cur += " " + l.trim();
    else flush();
  }
  flush();
  return out.filter(Boolean);
}
const bullets = (lines: string[]) => listItems(lines, false);
const numbered = (lines: string[]) => listItems(lines, true);

const checkbox = (s: string) => s.replace(/^\[[ xX]?\]\s*/, "").replace(/\s*---\s*/g, " — ");

/* ─── medicine identity ─────────────────────────────────────────────────── */

/** "Rosaday-5 (spelling as entered)" → "rosaday"; "Lipophage/orlistat 60 mg" → "lipophage" */
export function medKey(name: string): string {
  const first = cleanInline(name).toLowerCase().split(/[\s/(]+/)[0] ?? "";
  return first.replace(/[^a-z0-9-]/g, "").replace(/-\d+$/, "");
}

function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

const sameMed = (a: string, b: string) => a === b || (a.length >= 5 && b.length >= 5 && editDistance(a, b) <= 1);

/** Display name: drop dosage-form words and "(spelling as entered)"-style remarks. */
function displayName(raw: string): string {
  return cleanInline(raw)
    .replace(/\((?:spelling|as entered|\d+ each)[^)]*\)/gi, "")
    .replace(/\b(tablet|capsule|injection)s?\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

/* ─── timing ────────────────────────────────────────────────────────────── */

const DAY_WORDS: [RegExp, Weekday][] = [
  [/\bsundays?\b/i, "sun"],
  [/\bmondays?\b/i, "mon"],
  [/\btuesdays?\b/i, "tue"],
  [/\bwednesdays?\b/i, "wed"],
  [/\bthursdays?\b/i, "thu"],
  [/\bfridays?\b/i, "fri"],
  [/\bsaturdays?\b/i, "sat"],
];

export function slotsFrom(text: string): MedTimeSlot[] {
  const out: MedTimeSlot[] = [];
  const add = (s: MedTimeSlot) => !out.includes(s) && out.push(s);
  if (/\bearly morning\b|\bempty stomach\b|\bon waking\b/i.test(text)) add("early_morning");
  if (/\bmorning\b/i.test(text.replace(/early morning/gi, ""))) add("morning");
  if (/\bafternoon\b|\bafter lunch\b|\bbefore lunch\b/i.test(text)) add("afternoon");
  if (/\bevening\b|\bnight\b|\bafter dinner\b|\bbefore dinner\b/i.test(text)) add("evening");
  if (/\bbed ?time\b|\bat bed\b|\bHS\b/.test(text)) add("bedtime");
  return out;
}

export function daysFrom(text: string): Weekday[] {
  return DAY_WORDS.filter(([re]) => re.test(text)).map(([, d]) => d);
}

const isAsNeeded = (text: string) => /\bSOS\b|\bas needed\b|\bif needed\b|\bp\.?r\.?n\.?\b/i.test(text);
const isWeekly = (text: string) => /\bweekly\b|once a week/i.test(text);

function foodFrom(text: string): string | null {
  const m = text.match(/\b(within \d+ minutes after food|(?:after|before|with) (?:breakfast|lunch|dinner|meals?|food)|with or without food|empty stomach)\b/i);
  return m ? m[1].charAt(0).toUpperCase() + m[1].slice(1) : null;
}

/* ─── accumulation ──────────────────────────────────────────────────────── */

interface RxLine {
  rxId: string;
  rxDate: string | null;
  clinician: string | null;
  name: string;
  dose: string;
  timing: string;
  frequency: string;
  instructions: string;
}

interface Draft {
  key: string;
  names: string[];
  rx: RxLine[]; // in document order
  current: { name: string; dose: string; timing: string; source: string } | null;
  reconciliation: string[];
  extraNotes: string[];
  history: MedHistoryEntry[];
  doses: MedDose[];
  flags: string[];
  inPharmacyOrder: boolean;
}

class Registry {
  drafts: Draft[] = [];
  get(name: string): Draft {
    const key = medKey(name);
    let d = this.drafts.find((x) => sameMed(x.key, key));
    if (!d) {
      d = { key, names: [], rx: [], current: null, reconciliation: [], extraNotes: [], history: [], doses: [], flags: [], inPharmacyOrder: false };
      this.drafts.push(d);
    }
    if (!d.names.includes(name)) d.names.push(name);
    return d;
  }
  /** Drafts whose name appears in a free-text sentence. */
  mentionedIn(text: string): Draft[] {
    const words = cleanInline(text).toLowerCase();
    const terms = (n: string) => {
      const c = cleanInline(n).toLowerCase();
      const first = c.split(/[\s/(]+/)[0];
      const generic = [...c.matchAll(/\(([a-z][a-z-]+)\)|\/([a-z][a-z-]+)/g)].map((m) => m[1] ?? m[2]);
      return [first, ...generic].map((w) => w.replace(/[^a-z0-9-]/g, "")).filter((w) => w.length >= 4);
    };
    return this.drafts.filter((d) => d.names.some((n) => terms(n).some((w) => new RegExp(`(^|[^a-z])${w.replace(/-/g, "\\-")}`).test(words))));
  }
}

const dl = (date: string | null, label?: string) => (date ? formatDate(date, date.length === 7 ? "month" : "day") : label ?? "Date not stated");

/* ─── main ──────────────────────────────────────────────────────────────── */

export function parseMediMarkdown(md: string, source: SourceRef, idPrefix = "seed-rx"): MediParseResult {
  const text = md.replace(/\r\n?/g, "\n");
  const allLines = text.split("\n");
  const sections = parseSections(text);
  const now = new Date().toISOString();
  const readOnly = source.kind === "seed";
  const reg = new Registry();
  const prescriptions: Prescription[] = [];
  const notes: HealthNote[] = [];
  const result: MediParseResult = { prescriptions, medications: [], notes, notices: [], checklist: [], questions: [], safety: [], weekly: [], meta: [] };

  // Header (before the first section) — "**Last updated:** …" facts and the disclaimer quote.
  const firstHead = allLines.findIndex((l, i) => i > 0 && /^##\s/.test(l));
  const preamble = allLines.slice(1, firstHead < 0 ? allLines.length : firstHead);
  const pre = fieldsAndParagraphs(preamble);
  for (const line of pre.rest()) {
    const i = line.indexOf(": ");
    result.meta.push({ label: line.slice(0, i), value: line.slice(i + 2).replace(/\.$/, "") });
  }
  result.notices.push(...blockquotes(preamble).filter(Boolean).reduce<string[]>((acc, l) => (acc.length ? [acc[0] + " " + l] : [l]), []));

  // Record sources line (usually at the end) — keep as meta and use filenames for documents.
  const sourcesBlock = rawBlocks(allLines).find((b) => /^\*\*Record sources:?\*\*/i.test(b));
  const sourceFiles = sourcesBlock ? [...sourcesBlock.matchAll(/\*([^*]+?\.(?:pdf|png|jpe?g))\*/gi)].map((m) => m[1]) : [];
  if (sourcesBlock) result.meta.push({ label: "Record sources", value: cleanInline(sourcesBlock.replace(/^\*\*Record sources:?\*\*/i, "")) });

  const h2 = sections.filter((s) => s.level === 2);
  const childrenOf = (parent: MdSection) => {
    const i = sections.indexOf(parent);
    const out: MdSection[] = [];
    for (let k = i + 1; k < sections.length && sections[k].level > parent.level; k++) if (sections[k].level === parent.level + 1) out.push(sections[k]);
    return out;
  };

  /* 1 ── formal prescription history (processed first: gives clinician / Rx links) */
  const historySec = h2.find((s) => /prescription history|prescriptions?$/i.test(s.title));
  for (const sub of historySec ? childrenOf(historySec) : []) {
    const title = sub.title.replace(/^[A-Z]\.\s*/, "");
    // "(after 24-Oct-2026)" is a bound, not the event date
    const date = /\bafter\b/i.test(title) ? null : parseLooseDate(title).date;
    const { fields, paras, rest } = fieldsAndParagraphs(sub.lines);
    const tables = tablesIn(sub.lines);
    const afterMatch = title.match(/\bafter ([^)]+)\)?/i);
    const id = `${idPrefix}-${date ?? "undated"}-${slugify(title).slice(0, 40)}`;

    if (/pharmacy|order/i.test(title)) {
      const t = tables[0];
      const items = t ? t.rows.map((r) => ({ name: at(r, col(t, "item", "medicine", "name")), detail: at(r, col(t, "quantity", "qty")) ? `Qty ${at(r, col(t, "quantity", "qty"))}` : null })) : [];
      prescriptions.push({
        id, date, dateLabel: dl(date, title), title: title.replace(/\s*dated.*$/i, "") || "Pharmacy order",
        kind: "pharmacy_order", details: [...paras, ...rest()].join(" ") || null, items,
        clinician: null, facility: null, documentPath: null, documentName: null, documentType: null, extractedText: null,
        verification: "confirmed", source, createdAt: now, readOnly,
      });
      for (const it of items) {
        const d = reg.get(it.name);
        d.inPharmacyOrder = true;
        d.history.push({ date, dateLabel: dl(date), text: `Pharmacy order: ${displayName(it.name)}${it.detail ? ` — ${it.detail.toLowerCase()}` : ""} (order quantity, not a dose)` });
      }
      for (const p of rest()) for (const d of reg.mentionedIn(p)) d.extraNotes.push(p);
      continue;
    }

    if (/inventory|stock/i.test(title)) {
      const t = tables[0];
      const d = parseLooseDate(title);
      const lines = t ? t.rows.map((r) => `${at(r, 0)}: ${at(r, 1)}`) : [];
      notes.push({
        id: `${id}-note`, date: d.date, dateLabel: dl(d.date, title), category: "medication", title,
        body: [...paras, lines.length ? `Reported: ${lines.join("; ")}.` : ""].filter(Boolean).join(" "),
        kind: "note", source, createdAt: now, readOnly,
      });
      if (t) for (const r of t.rows) reg.get(at(r, 0)).history.push({ date: d.date, dateLabel: dl(d.date, title), text: `Stock reported: ${at(r, 1)} left (inventory, not a prescription)` });
      for (const p of paras) for (const m of reg.mentionedIn(p)) m.extraNotes.push(p);
      continue;
    }

    if (/prescription dated|medical prescription/i.test(title)) {
      const doctor = field(fields, "doctor", "prescriber", "clinician");
      const diagnoses = (field(fields, "diagnos") ?? "").split(/;\s*/).map((x) => x.replace(/\.$/, "").trim()).filter(Boolean);
      const followUp = field(fields, "followup", "follow");
      const otherKey = Object.keys(fields).find((k) => k.startsWith("otherinstructions") || k.startsWith("instructions"));
      const instructions = [...(followUp ? [`Follow-up / tests: ${followUp}`] : []), ...(otherKey ? inlineList(fields[otherKey]) : [])];
      const month = date ? new Date(`${date}T00:00:00Z`).toLocaleString("en-GB", { month: "long", timeZone: "UTC" }) : null;
      prescriptions.push({
        id, date, dateLabel: dl(date, title),
        title: /detailed/i.test(title) ? "Detailed medical prescription" : "Medical prescription",
        kind: "prescription",
        details: [...paras, ...rest("doctor", "prescriber", "clinician", "patient", "diagnos", "followup", "follow", "otherinstructions", "instructions")].join(" ") || null,
        patientDetails: field(fields, "patient"),
        diagnoses, instructions,
        clinician: doctor, facility: null, documentPath: null,
        documentName: sourceFiles.find((f) => month && f.toLowerCase().includes(month.toLowerCase())) ?? null,
        documentType: null, extractedText: null,
        verification: "confirmed", source, createdAt: now, readOnly,
      });
      const t = tables.find((x) => col(x, "medicine", "drug", "item") >= 0);
      const rxRecord = prescriptions[prescriptions.length - 1];
      rxRecord.items = [];
      if (t) {
        for (const r of t.rows) {
          const name = at(r, col(t, "medicine", "drug", "item"));
          if (NOT_AVAILABLE.test(name)) continue;
          const line: RxLine = {
            rxId: id, rxDate: date, clinician: doctor, name,
            dose: at(r, col(t, "dose", "strength")),
            timing: at(r, col(t, "timing", "time")),
            frequency: at(r, col(t, "frequency", "duration")),
            instructions: at(r, col(t, "instruction", "remark")),
          };
          rxRecord.items!.push({ name: displayName(name), detail: [line.dose, line.timing, line.frequency].filter(Boolean).join(" · ") + (line.instructions ? ` — ${line.instructions}` : "") });
          const d = reg.get(name);
          d.rx.push(line);
          d.history.push({
            date, dateLabel: dl(date),
            text: `Prescribed${doctor ? ` by ${doctor.replace(/\s*\(.*\)$/, "")}` : ""}: ${[line.dose, line.timing, line.frequency].filter(Boolean).join(" · ")}${line.instructions ? ` — ${line.instructions}` : ""}`,
          });
        }
      }
      continue;
    }

    // Conversation updates / user-reported changes → notes, plus history lines on the medicines they mention.
    const items = [...bullets(sub.lines), ...numbered(sub.lines).map(cleanInline)];
    const userReported = /user[- ]reported|later/i.test(title);
    const afterDate = afterMatch?.[1];
    const dayInItems = items.map((x) => parseLooseDate(x)).find((x) => x.precision === "day")?.date ?? null;
    const firstDate = afterDate ? null : dayInItems ?? date;
    const label = firstDate ? dl(firstDate) : afterDate ? `After ${dl(parseLooseDate(afterDate).date, afterDate)}` : "Date not stated";
    notes.push({
      id: `${id}-note`, date: firstDate, dateLabel: label, category: "medication",
      title: title.replace(/\s*\(.*\)\s*$/, ""),
      body: [...items, ...paras, ...rest()].join(" "),
      kind: "note", source, createdAt: now, readOnly,
    });
    for (const it of items) for (const d of reg.mentionedIn(it)) d.history.push({ date: firstDate, dateLabel: label, text: `${userReported ? "User-reported: " : ""}${it}` });
  }

  /* 2 ── latest reported plan → the only source of "active" */
  const planSec = h2.find((s) => /latest|current/i.test(s.title) && /plan|medication/i.test(s.title));
  if (planSec) {
    const t = tablesIn(planSec.lines).find((x) => col(x, "medicine", "drug") >= 0);
    if (t) {
      for (const r of t.rows) {
        const name = at(r, col(t, "medicine", "drug"));
        if (NOT_AVAILABLE.test(name)) continue;
        const d = reg.get(name);
        d.current = { name, dose: at(r, col(t, "latest", "dose")), timing: at(r, col(t, "timing", "frequency")), source: at(r, col(t, "source", "status")) };
      }
    }
    for (const p of fieldsAndParagraphs(planSec.lines).paras) {
      if (/^this section/i.test(p)) continue;
      for (const d of reg.mentionedIn(p)) d.extraNotes.push(p);
    }
    for (const sub of childrenOf(planSec)) {
      if (/taken|dose log|administ/i.test(sub.title)) {
        for (const tt of tablesIn(sub.lines)) {
          for (const r of tt.rows) {
            const date = parseLooseDate(at(r, col(tt, "date"))).date;
            const med = at(r, col(tt, "medicine", "drug"));
            if (!date || !med) continue;
            reg.get(med).doses.push({ date, dose: at(r, col(tt, "dose")) || null, timing: at(r, col(tt, "timing", "time")) || null, note: at(r, col(tt, "status", "source", "note")) || null });
          }
        }
      } else if (/weekly|overview/i.test(sub.title)) {
        for (const p of fieldsAndParagraphs(sub.lines).paras) for (const d of reg.mentionedIn(p)) d.extraNotes.push(p);
      }
    }
  }

  /* 3 ── reconciliation table: status wording for every medicine on record */
  const recSec = h2.find((s) => /reconcil|previous medicines|status/i.test(s.title));
  if (recSec) {
    const t = tablesIn(recSec.lines).find((x) => col(x, "medicine", "drug") >= 0);
    if (t) {
      for (const r of t.rows) {
        const name = at(r, col(t, "medicine", "drug"));
        if (!name) continue;
        const d = reg.get(name);
        const status = at(r, col(t, "status", "latest"));
        const earlier = at(r, col(t, "earlier", "record"));
        d.reconciliation.push(`${name}: ${status}${earlier ? ` (earlier record: ${earlier})` : ""}`);
      }
    }
  }

  /* 4 ── questions, safety, log, checklist */
  for (const s of h2) {
    if (/question|clarify/i.test(s.title)) result.questions = numbered(s.lines).map(cleanInline);
    if (/safety/i.test(s.title)) {
      result.safety = bullets(s.lines);
      for (const b of result.safety) for (const d of reg.mentionedIn(b)) d.extraNotes.push(`Safety: ${b}`);
    }
    if (/medication log|dose log/i.test(s.title)) {
      for (const t of tablesIn(s.lines)) {
        for (const r of t.rows) {
          const date = parseLooseDate(at(r, col(t, "date"))).date; // template rows ("YYYY-MM-DD") have no date
          const med = at(r, col(t, "medicine", "drug"));
          if (!date || !med || !/yes|taken|✓|☑/i.test(at(r, col(t, "taken")))) continue;
          reg.get(med).doses.push({ date, dose: at(r, col(t, "dose")) || null, timing: at(r, col(t, "time")) || null, note: [at(r, col(t, "symptom")), at(r, col(t, "notes"))].filter(Boolean).join(" · ") || null });
        }
      }
      for (const sub of childrenOf(s)) if (/checklist/i.test(sub.title)) result.weekly = bullets(sub.lines).map(checkbox);
    }
    if (/recovery|capture/i.test(s.title)) result.checklist = bullets(s.lines);
  }
  for (const q of result.questions) for (const d of reg.mentionedIn(q)) d.flags.push(q);

  /* 5 ── build medication records */
  for (const d of reg.drafts) {
    const latestRx = [...d.rx].sort((a, b) => (a.rxDate ?? "").localeCompare(b.rxDate ?? "")).at(-1) ?? null;
    const cur = d.current;
    const curSource = cur?.source ?? "";
    const reportedByUser = /user[- ]?(later )?reported|user-selected|per user/i.test(curSource);

    // Timing: the current plan wins; if it gives no time of day, use the latest prescription's timing column.
    const timingText = cur?.timing || latestRx?.timing || null;
    const asNeeded = isAsNeeded(`${cur?.timing ?? ""} ${latestRx?.timing ?? ""} ${latestRx?.frequency ?? ""}`) && !slotsFrom(cur?.timing ?? "").length;
    let slots = slotsFrom(cur?.timing ?? "");
    if (!slots.length && latestRx) slots = slotsFrom(latestRx.timing);
    const days = daysFrom(cur?.timing ?? latestRx?.timing ?? "");
    const weekly = isWeekly(`${cur?.timing ?? ""} ${latestRx?.frequency ?? ""}`);
    const schedule: MedScheduleEntry[] = asNeeded || (weekly && !days.length) ? [] : slots.map((slot) => ({ slot, time: null, ...(days.length ? { days } : {}) }));

    const numeric = (s: string | undefined) => (s && /\d/.test(s) ? s : null);
    const strength = numeric(cur?.dose) ?? (cur ? null : numeric(latestRx?.dose)) ?? (cur && !numeric(cur.dose) ? null : numeric(latestRx?.dose));
    const asNamed = (cur?.dose ?? latestRx?.dose ?? "").match(/^as named.*/i)?.[0] ?? null;

    const course = cur && !/conflict|clarify/i.test(curSource) ? curSource.match(/prescription:?\s*(\d+)\s*days?/i) : null;
    const instructions = latestRx?.instructions ?? "";
    const statusText = d.reconciliation.join(" ");
    const statusUnclear = !cur && /unclear|confirm whether|not verified|planned|reported only/i.test(statusText);

    let verification: Verification;
    if (cur) verification = reportedByUser ? "user_reported" : latestRx ? "confirmed" : "historical_unverified";
    else verification = latestRx ? "confirmed" : "historical_unverified";

    const name = displayName(cur?.name ?? latestRx?.name ?? d.names[0]);
    d.history.sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999"));
    if (cur) d.history.push({ date: null, dateLabel: "Latest reported plan", text: `${[cur.dose, cur.timing].filter(Boolean).join(" · ")}${curSource ? ` — ${curSource}` : ""}` });

    result.medications.push({
      id: `${idPrefix}-med-${slugify(name)}`,
      prescriptionId: latestRx?.rxId ?? null,
      name,
      strength,
      dosage: asNamed && !strength ? "As named in the prescription" : null,
      frequency: cur?.timing || latestRx?.frequency || null,
      route: /subcutaneous/i.test(instructions) ? "Subcutaneous injection" : null,
      prescribedDate: latestRx?.rxDate ?? null,
      startDate: null,
      endDate: null,
      foodInstructions: foodFrom(cur?.timing ?? "") ?? foodFrom(instructions) ?? foodFrom(latestRx?.timing ?? ""),
      indication: null,
      clinician: latestRx?.clinician ?? null,
      prescriptionSource: source.label,
      schedule,
      status: cur ? "active" : "historical",
      statusUnclear,
      notes: [curSource, ...d.extraNotes, cur ? "" : statusText].filter(Boolean).join(" ") || null,
      verification,
      timingText,
      asNeeded,
      courseDays: course ? Number(course[1]) : null,
      flags: [...new Set(d.flags)],
      doseLog: d.doses.sort((a, b) => b.date.localeCompare(a.date)),
      history: d.history,
      source,
      createdAt: now,
      readOnly,
    });
  }

  // Active first, then by name.
  result.medications.sort((a, b) => Number(b.status === "active") - Number(a.status === "active") || a.name.localeCompare(b.name));
  return result;
}
