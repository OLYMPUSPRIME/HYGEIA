import type { DatePrecision } from "../../types/health.ts";

const MONTHS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export interface LooseDate {
  date: string | null;
  precision: DatePrecision;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function todayISO(now = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function isISODay(s: string | null | undefined): s is string {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function monthIndex(word: string): number {
  const w = word.toLowerCase();
  return MONTHS.findIndex((m) => m === w || m.slice(0, 3) === w.slice(0, 3));
}

/**
 * Parse a date in any of the shapes found in the source files / imports:
 * 2026-08-16 · 2026-08 · 16/08/2026 · 16-08-2026 · 7 October 2026 · October 7, 2026 · Aug 2026
 * Never invents a day: a month-only value stays month precision.
 */
export function parseLooseDate(raw: string | null | undefined): LooseDate {
  if (!raw) return { date: null, precision: "unknown" };
  const s = String(raw).replace(/\*\*/g, "").trim();

  let m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) {
    const iso = `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
    if (isISODay(iso)) return { date: iso, precision: "day" };
  }
  m = s.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/);
  if (m) {
    // Day-first (as used in India / UK)
    const iso = `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
    if (isISODay(iso)) return { date: iso, precision: "day" };
  }
  // "6 July 2026", "06-Jul-2026"
  m = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?[\s-]+([A-Za-z]{3,9})\.?,?[\s-]+(\d{4})\b/);
  if (m && monthIndex(m[2]) >= 0) {
    const iso = `${m[3]}-${pad(monthIndex(m[2]) + 1)}-${pad(+m[1])}`;
    if (isISODay(iso)) return { date: iso, precision: "day" };
  }
  m = s.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/);
  if (m && monthIndex(m[1]) >= 0) {
    const iso = `${m[3]}-${pad(monthIndex(m[1]) + 1)}-${pad(+m[2])}`;
    if (isISODay(iso)) return { date: iso, precision: "day" };
  }
  m = s.match(/(\d{4})-(\d{1,2})(?!\d|-\d)/);
  if (m && +m[2] >= 1 && +m[2] <= 12) return { date: `${m[1]}-${pad(+m[2])}`, precision: "month" };
  m = s.match(/\b([A-Za-z]{3,9})\.?\s+(\d{4})\b/);
  if (m && monthIndex(m[1]) >= 0) return { date: `${m[2]}-${pad(monthIndex(m[1]) + 1)}`, precision: "month" };

  return { date: null, precision: "unknown" };
}

/** Parse "2026-10-07 to 2026-10-13" or "7–13 October 2026" into a range. */
export function parseDateRange(raw: string | null | undefined): { start: string | null; end: string | null } {
  if (!raw) return { start: null, end: null };
  const s = raw.replace(/\*\*/g, "");
  const isoAll = [...s.matchAll(/(\d{4}-\d{2}-\d{2})/g)].map((x) => x[1]);
  if (isoAll.length >= 2) return { start: isoAll[0], end: isoAll[1] };
  // 7–13 October 2026
  const m = s.match(/\b(\d{1,2})\s*[–—-]\s*(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})/);
  if (m && monthIndex(m[3]) >= 0) {
    const mm = pad(monthIndex(m[3]) + 1);
    return { start: `${m[4]}-${mm}-${pad(+m[1])}`, end: `${m[4]}-${mm}-${pad(+m[2])}` };
  }
  const one = parseLooseDate(s);
  return { start: one.precision === "day" ? one.date : null, end: null };
}

/** For sorting / charting: month-precision dates sit mid-month. */
export function dateSortKey(date: string | null | undefined): number {
  if (!date) return Number.NEGATIVE_INFINITY;
  if (/^\d{4}-\d{2}$/.test(date)) return new Date(`${date}-15T12:00:00`).getTime();
  const t = new Date(`${date.slice(0, 10)}T12:00:00`).getTime();
  return Number.isNaN(t) ? Number.NEGATIVE_INFINITY : t;
}

export function formatDate(date: string | null | undefined, precision?: DatePrecision): string {
  if (!date) return "Date unknown";
  if (precision === "month" || /^\d{4}-\d{2}$/.test(date)) {
    const [y, mo] = date.split("-");
    return `${SHORT[+mo - 1]} ${y}`;
  }
  const [y, mo, d] = date.slice(0, 10).split("-");
  if (!y || !mo || !d) return date;
  return `${+d} ${SHORT[+mo - 1]} ${y}`;
}

export function formatDateLong(date: string): string {
  const d = new Date(`${date}T12:00:00`);
  return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return todayISO(d);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((dateSortKey(b) - dateSortKey(a)) / 86_400_000);
}

export function inRange(day: string, start: string | null, end: string | null): boolean {
  if (!start) return false;
  if (day < start) return false;
  if (end && day > end) return false;
  return true;
}
