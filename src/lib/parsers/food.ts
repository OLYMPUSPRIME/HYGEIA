import {
  MEAL_SLOT_KEYS,
  MEAL_SLOT_LABELS,
  type DailyTargets,
  type DietPlan,
  type MealComponent,
  type MealOption,
  type MealSlot,
  type MealSlotKey,
  type NutritionFacts,
  type PortionGuide,
  type RotationDay,
  type SourceRef,
  type SwapGroup,
} from "../../types/health.ts";
import { parseDateRange, parseLooseDate } from "../utils/dates.ts";
import { parseNumber, slugify } from "../utils/misc.ts";
import {
  blockquotes,
  bullets,
  cleanInline,
  metadata,
  numbered,
  paragraphs,
  parseSections,
  parseTables,
  type MdSection,
} from "./markdown.ts";

export function matchSlot(label: string): MealSlotKey | null {
  const s = label.toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
  if (/early\s*breakfast|pre\s*breakfast|wake\s*up/.test(s)) return "early_breakfast";
  if (/mid\s*morning|morning snack/.test(s)) return "mid_morning";
  if (/evening snack|evening|tea time|afternoon snack/.test(s)) return "evening_snack";
  if (/bed\s*time|before bed|night cap/.test(s)) return "bedtime";
  if (/breakfast/.test(s)) return "breakfast";
  if (/lunch/.test(s)) return "lunch";
  if (/dinner|supper/.test(s)) return "dinner";
  return null;
}

const UNIT = "(?:ml|l|g|kg|tbsp|tsp|katori|katoris|bowls?|pieces?|pcs|handfuls?|cups?|glass(?:es)?|slices?|serving|servings|medium|small|large)";

/** "Carom water 300 ml" → {item:"Carom water", quantity:"300 ml"}; "3 idli" → {item:"idli", quantity:"3"} */
export function parseComponent(raw: string): MealComponent {
  let text = raw.trim();
  let note: string | null = null;
  const paren = text.match(/\(([^)]*)\)/);
  if (paren) {
    note = paren[1].trim();
    text = text.replace(paren[0], "").replace(/\s+/g, " ").trim();
  }
  const lead = text.match(new RegExp(`^(\\d+(?:\\.\\d+)?(?:\\s*${UNIT})?)\\s+(.+)$`, "i"));
  if (lead) return { item: lead[2].trim(), quantity: lead[1].trim(), note };
  const trail = text.match(new RegExp(`^(.+?)\\s+(\\d+(?:\\.\\d+)?\\s*${UNIT}?)$`, "i"));
  if (trail) return { item: trail[1].trim(), quantity: trail[2].trim(), note };
  return { item: text, quantity: null, note };
}

export function parseNutrition(text: string): NutritionFacts {
  const grab = (re: RegExp) => {
    const m = text.match(re);
    return m ? parseNumber(m[1]) : null;
  };
  return {
    calories: grab(/([\d,]+(?:\.\d+)?)\s*kcal/i),
    protein: grab(/(\d+(?:\.\d+)?)\s*g\s*protein/i),
    carbs: grab(/(\d+(?:\.\d+)?)\s*g\s*carb/i),
    fat: grab(/(\d+(?:\.\d+)?)\s*g\s*fat/i),
    fibre: grab(/(\d+(?:\.\d+)?)\s*g\s*fib(?:re|er)/i),
  };
}

/** One numbered option line: "<meal> — 69 kcal; 2 g protein, …" */
export function parseOptionLine(line: string, slot: MealSlotKey, index: number, planId: string): MealOption | null {
  const clean = cleanInline(line);
  const m = clean.match(/^(.*?)\s+[—–-]{1,2}\s+(\d[\d,]*(?:\.\d+)?\s*kcal.*)$/i);
  const name = (m ? m[1] : clean).replace(/[.;]+$/, "").trim();
  if (!name) return null;
  const nutrition = parseNutrition(m ? m[2] : "");
  const components = name.split(/\s+\+\s+/).map(parseComponent);
  return {
    id: `${planId}__${slot}__${index}`,
    slot,
    index,
    name,
    components,
    nutrition,
    sourceText: clean,
  };
}

function emptyTargets(): DailyTargets {
  return { calories: null, protein: null, carbs: null, fat: null, fibre: null, waterL: null };
}

function parseTargets(lines: string[], text: string): DailyTargets {
  const t = emptyTargets();
  const kcal = text.match(/([\d,]{3,6})\s*kcal\s*\/\s*day/i) || text.match(/calor(?:ie|y)\s*target[^\d]*([\d,]{3,6})/i);
  if (kcal) t.calories = parseNumber(kcal[1]);
  for (const b of bullets(lines)) {
    const m = b.match(/^(protein|carbohydrates?|carbs|fat|fib(?:re|er)|water|calories|energy)\s*:\s*(.+)$/i);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = parseNumber(m[2]);
    const pct = m[2].match(/\((\d+(?:\.\d+)?)\s*%\)/);
    if (key.startsWith("protein")) {
      t.protein = val;
      t.proteinPct = pct ? +pct[1] : null;
    } else if (key.startsWith("carb")) {
      t.carbs = val;
      t.carbsPct = pct ? +pct[1] : null;
    } else if (key === "fat") {
      t.fat = val;
      t.fatPct = pct ? +pct[1] : null;
    } else if (key.startsWith("fib")) t.fibre = val;
    else if (key === "water") t.waterL = val;
    else if (key === "calories" || key === "energy") t.calories = val;
  }
  return t;
}

function parseTimings(lines: string[]): { slot: MealSlotKey; window: string; kcal: number | null }[] {
  const out: { slot: MealSlotKey; window: string; kcal: number | null }[] = [];
  for (const b of bullets(lines)) {
    const m = b.match(/^(.+?),\s*([\d:.]+\s*[–—-]\s*[\d:.]+\s*(?:AM|PM)?)\s*:\s*(?:about|approx\.?|~)?\s*([\d,]+)\s*kcal/i);
    if (!m) continue;
    const slot = matchSlot(m[1]);
    if (slot) out.push({ slot, window: m[2].trim(), kcal: parseNumber(m[3]) });
  }
  return out;
}

function parseSwapList(lines: string[]): SwapGroup[] {
  return bullets(lines)
    .map((b) => {
      const i = b.indexOf(":");
      if (i < 0) return null;
      return {
        group: b.slice(0, i).trim(),
        items: b
          .slice(i + 1)
          .split(",")
          .map((x) => x.replace(/\.$/, "").trim())
          .filter(Boolean),
      };
    })
    .filter((x): x is SwapGroup => !!x);
}

function parsePortions(lines: string[]): PortionGuide[] {
  return bullets(lines)
    .map((b) => {
      const i = b.indexOf(":");
      return i < 0 ? null : { vessel: b.slice(0, i).trim(), volume: b.slice(i + 1).trim() };
    })
    .filter((x): x is PortionGuide => !!x);
}

const DATE_HEADING = /^(\d{4}-\d{2}-\d{2}(?:\s*(?:to|–|—|-)\s*\d{4}-\d{2}-\d{2})?)\s*[—–-]+\s*(.+)$/;

function planFromSection(
  head: MdSection,
  subs: MdSection[],
  source: SourceRef,
  idPrefix: string,
): DietPlan {
  const hm = head.title.match(DATE_HEADING);
  const dateLabel = hm ? hm[1] : head.title;
  const rawName = hm ? hm[2] : head.title;
  const name = rawName.replace(/\((source|pdf|source pdf)[^)]*\)/i, "").trim();
  const meta = metadata(head.lines);
  const range = meta["plan dates"] ? parseDateRange(meta["plan dates"]) : parseDateRange(dateLabel);
  const start = range.start ?? parseDateRange(dateLabel).start;
  const end = range.end ?? parseDateRange(dateLabel).end;
  const id = `${idPrefix}-${start ?? "undated"}-${slugify(name)}`;

  const text = head.lines.join("\n");
  const targets = parseTargets(head.lines, text);
  const timings = parseTimings(head.lines);

  const slotsMap = new Map<MealSlotKey, MealSlot>();
  const ensure = (key: MealSlotKey) => {
    if (!slotsMap.has(key)) {
      const t = timings.find((x) => x.slot === key);
      slotsMap.set(key, {
        key,
        label: MEAL_SLOT_LABELS[key],
        timeWindow: t?.window ?? null,
        calorieTarget: t?.kcal ?? null,
        options: [],
      });
    }
    return slotsMap.get(key)!;
  };
  timings.forEach((t) => ensure(t.slot));

  let swapList: SwapGroup[] = [];
  let portionGuide: PortionGuide[] = [];
  const subNotes: string[] = [];
  for (const sub of subs) {
    if (/swap/i.test(sub.title)) {
      swapList = parseSwapList(sub.lines);
      continue;
    }
    if (/portion|vessel/i.test(sub.title)) {
      portionGuide = parsePortions(sub.lines);
      continue;
    }
    const slot = matchSlot(sub.title.replace(/options?/i, ""));
    if (slot) {
      const s = ensure(slot);
      numbered(sub.lines).forEach((line, i) => {
        const opt = parseOptionLine(line, slot, i + 1, id);
        if (opt) s.options.push(opt);
      });
      continue;
    }
    subNotes.push(...paragraphs(sub.lines), ...bullets(sub.lines));
  }

  // Notes: free-form bullets & paragraphs that are not targets/timings/metadata.
  const notes = [
    ...paragraphs(head.lines).filter((p) => !/^(Source|Prepared for|Plan dates|Coach|Reviewed):/i.test(p)),
    ...bullets(head.lines).filter(
      (b) =>
        !/^(protein|carbohydrates?|carbs|fat|fib(?:re|er)|water|calories|energy)\s*:/i.test(b) &&
        !timings.some((t) => b.toLowerCase().startsWith(MEAL_SLOT_LABELS[t.slot].toLowerCase().split(" ")[0])),
    ),
    ...subNotes,
  ];

  const slots = MEAL_SLOT_KEYS.filter((k) => slotsMap.has(k)).map((k) => slotsMap.get(k)!);
  const complete = slots.some((s) => s.options.length > 0);
  const reviewed = meta["reviewed"] ? parseLooseDate(meta["reviewed"]).date : null;

  return {
    id,
    name: name.charAt(0).toUpperCase() + name.slice(1),
    dateLabel,
    startDate: start,
    endDate: end,
    sourceDocument: meta["source"] ?? null,
    coach: meta["coach"] ?? null,
    preparedFor: meta["prepared for"] ?? null,
    reviewedOn: reviewed,
    notes,
    targets,
    slots,
    swapList,
    portionGuide,
    complete,
    source,
    createdAt: new Date().toISOString(),
  };
}

export interface FoodParseResult {
  plans: DietPlan[];
  rotation: RotationDay[];
  preferences: string[];
  notices: string[];
}

/**
 * Parse a HYGEIA diet Markdown file. Every dated level-3 heading (or, in an
 * uploaded single-plan file, the first heading) becomes a separate plan version.
 */
export function parseFoodMarkdown(md: string, source: SourceRef, idPrefix = "seed-plan"): FoodParseResult {
  const sections = parseSections(md);
  const notices = blockquotes(md.split(/\r?\n/));
  const plans: DietPlan[] = [];
  let rotation: RotationDay[] = [];
  let preferences: string[] = [];

  const dated = sections.filter((s) => DATE_HEADING.test(s.title));
  const planHeads = dated.length
    ? dated
    : // Uploaded file without dated headings: use the top-most heading that contains meal options.
      sections.filter((s) => s.level === Math.min(...sections.map((x) => x.level))).slice(0, 1);

  for (const head of planHeads) {
    const idx = sections.indexOf(head);
    const subs: MdSection[] = [];
    for (let i = idx + 1; i < sections.length && sections[i].level > head.level; i++) subs.push(sections[i]);
    plans.push(planFromSection(head, subs, source, idPrefix));
  }

  for (const s of sections) {
    if (/rotation/i.test(s.title)) {
      for (const t of parseTables(s.lines)) {
        rotation = t.rows
          .map((r) => ({ day: cleanInline(r[0] ?? ""), rotation: cleanInline(r[1] ?? "") }))
          .filter((r) => /day$/i.test(r.day));
      }
    }
    if (/preferences|refinements/i.test(s.title) && !/rotation/i.test(s.title) && s.level <= 2) {
      preferences = bullets(s.lines);
    }
  }

  return { plans, rotation, preferences, notices };
}

/** Parse a diet plan uploaded as JSON (shape documented in README). */
export function parseDietJson(data: unknown, source: SourceRef, idPrefix = "plan"): DietPlan[] {
  const arr = Array.isArray(data) ? data : [data];
  return arr.map((raw, n) => {
    const p = raw as Record<string, unknown>;
    const name = String(p.planName ?? p.name ?? `Imported plan ${n + 1}`);
    const start = parseLooseDate(String(p.effectiveStartDate ?? p.startDate ?? "")).date;
    const end = parseLooseDate(String(p.effectiveEndDate ?? p.endDate ?? "")).date;
    const id = `${idPrefix}-${start ?? "undated"}-${slugify(name)}-${Date.now().toString(36)}`;
    const t = (p.dailyTargets ?? p.targets ?? {}) as Record<string, unknown>;
    const slotsRaw = (p.mealSlots ?? p.slots ?? []) as Record<string, unknown>[];
    const slots: MealSlot[] = [];
    for (const s of slotsRaw) {
      const key = matchSlot(String(s.name ?? s.label ?? s.key ?? ""));
      if (!key || slots.some((x) => x.key === key)) continue;
      const opts = (s.options ?? []) as Record<string, unknown>[];
      slots.push({
        key,
        label: MEAL_SLOT_LABELS[key],
        timeWindow: (s.timeWindow ?? s.time ?? null) as string | null,
        calorieTarget: parseNumber(s.calorieTarget ?? s.calories),
        options: opts.map((o, i) => {
          const oname = String(o.name ?? "Unnamed meal");
          const ingredients = Array.isArray(o.ingredients) ? (o.ingredients as unknown[]) : null;
          return {
            id: `${id}__${key}__${i + 1}`,
            slot: key,
            index: i + 1,
            name: oname,
            components: ingredients
              ? ingredients.map((ing) =>
                  typeof ing === "string"
                    ? parseComponent(ing)
                    : {
                        item: String((ing as Record<string, unknown>).item ?? (ing as Record<string, unknown>).name ?? ""),
                        quantity: ((ing as Record<string, unknown>).quantity as string) ?? null,
                      },
                )
              : oname.split(/\s+\+\s+/).map(parseComponent),
            nutrition: {
              calories: parseNumber(o.calories ?? o.kcal),
              protein: parseNumber(o.protein),
              carbs: parseNumber(o.carbs ?? o.carbohydrates),
              fat: parseNumber(o.fat),
              fibre: parseNumber(o.fibre ?? o.fiber),
            },
          };
        }),
      });
    }
    slots.sort((a, b) => MEAL_SLOT_KEYS.indexOf(a.key) - MEAL_SLOT_KEYS.indexOf(b.key));
    return {
      id,
      name,
      dateLabel: [start, end].filter(Boolean).join(" to ") || "Undated",
      startDate: start,
      endDate: end,
      sourceDocument: (p.sourceDocument as string) ?? source.file ?? null,
      coach: (p.coach as string) ?? null,
      preparedFor: (p.preparedFor as string) ?? null,
      reviewedOn: null,
      notes: Array.isArray(p.notes) ? (p.notes as string[]) : [],
      targets: {
        calories: parseNumber(t.calories),
        protein: parseNumber(t.protein),
        carbs: parseNumber(t.carbs),
        fat: parseNumber(t.fat),
        fibre: parseNumber(t.fibre ?? t.fiber),
        waterL: parseNumber(t.water ?? t.waterL),
      },
      slots,
      swapList: [],
      portionGuide: [],
      complete: slots.some((s) => s.options.length > 0),
      source,
      createdAt: new Date().toISOString(),
    };
  });
}
