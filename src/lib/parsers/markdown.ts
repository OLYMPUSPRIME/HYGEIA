/* Minimal, dependency-free Markdown helpers tuned for HYGEIA's data files.
   Works identically in Node (seed loading) and the browser (imports). */

export interface MdSection {
  level: number;
  title: string;
  /** Lines between this heading and the next heading of ANY level */
  lines: string[];
  /** Lines until the next heading of the same or higher level (includes sub-sections) */
  allLines: string[];
}

export function parseSections(md: string): MdSection[] {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const heads: { idx: number; level: number; title: string }[] = [];
  lines.forEach((l, idx) => {
    const m = l.match(/^(#{1,6})\s+(.*)$/);
    if (m) heads.push({ idx, level: m[1].length, title: cleanInline(m[2]) });
  });
  return heads.map((h, i) => {
    const nextAny = heads[i + 1]?.idx ?? lines.length;
    const nextSame = heads.slice(i + 1).find((x) => x.level <= h.level)?.idx ?? lines.length;
    return {
      level: h.level,
      title: h.title,
      lines: lines.slice(h.idx + 1, nextAny),
      allLines: lines.slice(h.idx + 1, nextSame),
    };
  });
}

/** Remove bold/italic/code/link markup. */
export function cleanInline(s: string): string {
  return s
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/(^|\s)\*(\S.*?\S|\S)\*(?=\s|$|[.,;:])/g, "$1$2")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    // Pandoc output: hard line breaks ("\" at line end) and escaped punctuation ("\|")
    .replace(/\\(?=\s|$)/g, " ")
    .replace(/\\([|*_#[\]()<>-])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** Split one table row, re-joining cells that were split by a pipe inside parentheses. */
export function splitRow(line: string): string[] {
  const raw = line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|");
  const out: string[] = [];
  let buf: string | null = null;
  for (const cell of raw) {
    const piece: string = buf === null ? cell : `${buf}|${cell}`;
    const open = (piece.match(/\(/g) || []).length;
    const close = (piece.match(/\)/g) || []).length;
    if (open > close) {
      buf = piece;
      continue;
    }
    out.push(piece.trim());
    buf = null;
  }
  if (buf !== null) out.push(buf.trim());
  return out;
}

export interface MdTable {
  header: string[];
  rows: string[][];
}

export function parseTables(lines: string[]): MdTable[] {
  const tables: MdTable[] = [];
  let block: string[] = [];
  const flush = () => {
    if (block.length >= 2 && /^\s*\|?\s*:?-{2,}/.test(block[1])) {
      const header = splitRow(block[0]).map(cleanInline);
      const rows = block.slice(2).map((r) => splitRow(r));
      tables.push({ header, rows });
    }
    block = [];
  };
  for (const l of lines) {
    if (/^\s*\|.*\|\s*$/.test(l)) block.push(l);
    else flush();
  }
  flush();
  return tables;
}

/* ─── Pandoc "simple" and "multiline" tables ──────────────────────────────
   Column extents come from the dashed separator line; in multiline tables a
   cell wraps over several lines and rows are separated by blank lines.     */

export interface PandocTable {
  header: string[];
  rows: string[][];
  /** line range [start, end] the table occupies (inclusive) */
  start: number;
  end: number;
}

const SEP_LINE = /^\s*-{3,}(?:\s+-{3,})+\s*$/;
const RULE_LINE = /^\s*-{3,}\s*$/;

function columnStarts(sep: string): number[] {
  return [...sep.matchAll(/-+/g)].map((m) => m.index ?? 0);
}

function sliceColumns(line: string, starts: number[]): string[] {
  // A word straddling a column boundary (hand-edited tables) stays whole, in the left column.
  const cuts = starts.map((st, i) => {
    if (i === 0) return 0;
    let b = st;
    while (b < line.length && /\S/.test(line[b - 1] ?? "") && /\S/.test(line[b])) b++;
    return b;
  });
  return cuts.map((c, i) => line.slice(c, i + 1 < cuts.length ? cuts[i + 1] : undefined));
}

function joinCells(lines: string[], starts: number[]): string[] {
  const cols = starts.map(() => [] as string[]);
  for (const l of lines) sliceColumns(l, starts).forEach((c, i) => c.trim() && cols[i].push(c.trim()));
  return cols.map((c) => cleanInline(c.join(" ")));
}

export function parsePandocTables(lines: string[]): PandocTable[] {
  const out: PandocTable[] = [];
  const blank = (i: number) => i >= lines.length || !lines[i].trim();
  for (let i = 0; i < lines.length; i++) {
    if (!SEP_LINE.test(lines[i])) continue;
    const starts = columnStarts(lines[i]);
    // header: contiguous non-blank lines above, possibly opened by a full-width rule
    let h = i - 1;
    while (h >= 0 && !blank(h) && !RULE_LINE.test(lines[h])) h--;
    const multiline = h >= 0 && RULE_LINE.test(lines[h]);
    const headerLines = lines.slice(h + 1, i);
    if (!headerLines.length) continue;
    const header = joinCells(headerLines, starts);
    const rows: string[][] = [];
    let j = i + 1;
    if (multiline) {
      let buf: string[] = [];
      const flush = () => {
        if (buf.length) rows.push(joinCells(buf, starts));
        buf = [];
      };
      for (; j < lines.length && !RULE_LINE.test(lines[j]); j++) {
        if (blank(j)) flush();
        else buf.push(lines[j]);
      }
      flush();
    } else {
      for (; j < lines.length && !blank(j); j++) rows.push(joinCells([lines[j]], starts));
      j--;
    }
    out.push({ header, rows: rows.filter((r) => r.some(Boolean)), start: multiline ? h : h + 1, end: j });
    i = j;
  }
  return out;
}

/** The given lines with any Pandoc table regions blanked out (keeps indexes stable). */
export function withoutPandocTables(lines: string[]): string[] {
  const copy = [...lines];
  for (const t of parsePandocTables(lines)) for (let k = t.start; k <= t.end && k < copy.length; k++) copy[k] = "";
  return copy;
}

export function bullets(lines: string[]): string[] {
  return lines
    .filter((l) => /^\s*[-*+]\s+/.test(l))
    .map((l) => cleanInline(l.replace(/^\s*[-*+]\s+/, "")))
    .filter(Boolean);
}

export function numbered(lines: string[]): string[] {
  return lines
    .filter((l) => /^\s*\d+[.)]\s+/.test(l))
    .map((l) => l.replace(/^\s*\d+[.)]\s+/, "").trim());
}

/** Plain paragraphs (not list items, tables, headings or blockquotes). */
export function paragraphs(lines: string[]): string[] {
  const out: string[] = [];
  let buf: string[] = [];
  const flush = () => {
    if (buf.length) out.push(cleanInline(buf.join(" ")));
    buf = [];
  };
  for (const l of lines) {
    if (!l.trim() || /^\s*([-*+]|\d+[.)]|\||#|>)/.test(l)) flush();
    else buf.push(l.trim());
  }
  flush();
  return out.filter(Boolean);
}

export function blockquotes(lines: string[]): string[] {
  return lines.filter((l) => /^\s*>/.test(l)).map((l) => cleanInline(l.replace(/^\s*>\s?/, "")));
}

/** `**Key:** value` metadata lines */
export function metadata(lines: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const l of lines) {
    const m = l.match(/^\s*\*\*([^*]+?):?\*\*:?\s*(.+?)\s*$/);
    if (m) out[m[1].replace(/:$/, "").trim().toLowerCase()] = cleanInline(m[2]);
  }
  return out;
}

/** Normalise a header / key for fuzzy matching: "Waist-to-knee (cm)" → "waisttoknee" */
export function normKey(s: string): string {
  return s
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/\b(cm|kg|kgs|in)\b/g, "")
    .replace(/[^a-z]/g, "");
}

/** Contents of fenced code blocks, optionally filtered by language tag. */
export function codeBlocks(md: string, lang?: string): string[] {
  const out: string[] = [];
  const re = /```([a-z0-9_-]*)[^\n]*\n([\s\S]*?)```/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(md.replace(/\r\n?/g, "\n")))) {
    if (!lang || m[1].toLowerCase() === lang.toLowerCase()) out.push(m[2]);
  }
  return out;
}
