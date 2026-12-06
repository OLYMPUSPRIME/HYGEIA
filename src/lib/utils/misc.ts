export function uid(prefix = "rec"): string {
  const rnd =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${rnd}`;
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** "1,600" → 1600, "83 g" → 83, "4.5 L" → 4.5, "—" → null */
export function parseNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  const s = String(raw).replace(/\*\*/g, "").replace(/,/g, "").trim();
  const m = s.match(/-?\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) ? n : null;
}

export function round(n: number, dp = 1): number {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}

export function fmt(n: number | null | undefined, unit = "", dp = 1): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  const v = Number.isInteger(n) ? String(n) : String(round(n, dp));
  return unit ? `${v} ${unit}` : v;
}

export function signed(n: number, unit = "", dp = 1): string {
  const v = round(n, dp);
  const s = v > 0 ? `+${v}` : `${v}`;
  return unit ? `${s} ${unit}` : s;
}

export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

export function sum(ns: (number | null | undefined)[]): number {
  return ns.reduce<number>((a, b) => a + (typeof b === "number" ? b : 0), 0);
}

export const UNAVAILABLE = "Information unavailable — verify original prescription.";
