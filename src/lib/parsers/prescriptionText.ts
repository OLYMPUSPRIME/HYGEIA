import type { MedScheduleEntry, MedTimeSlot } from "../../types/health.ts";
import { parseLooseDate } from "../utils/dates.ts";

/**
 * Heuristic extraction of medication CANDIDATES from OCR / PDF text.
 * Nothing here is trusted: every candidate is shown for review and must be
 * confirmed by the user. Fields that cannot be read stay null.
 */
export interface MedicationCandidate {
  rawLine: string;
  name: string;
  strength: string | null;
  dosage: string | null;
  frequency: string | null;
  route: string | null;
  foodInstructions: string | null;
  durationText: string | null;
  schedule: MedScheduleEntry[];
}

export interface PrescriptionExtraction {
  date: string | null;
  clinician: string | null;
  facility: string | null;
  candidates: MedicationCandidate[];
}

const FORM = /\b(tab(?:let)?s?|cap(?:sule)?s?|syp|syrup|inj(?:ection)?|susp(?:ension)?|drops?|cream|oint(?:ment)?|gel|sachet|inhaler)\b\.?/i;
const STRENGTH = /\b(\d+(?:\.\d+)?\s*(?:mg|mcg|µg|g|ml|iu|units?|%)(?:\s*\/\s*\d+(?:\.\d+)?\s*(?:mg|ml|g))?)\b/i;
const PATTERN_DOSE = /\b([01½](?:\.5)?)\s*[-–]\s*([01½](?:\.5)?)\s*[-–]\s*([01½](?:\.5)?)(?:\s*[-–]\s*([01½](?:\.5)?))?\b/;
const FREQ = /\b(once daily|twice daily|thrice daily|once a day|twice a day|three times a day|OD|BD|BID|TDS|TID|QID|HS|SOS|PRN|weekly|once weekly|alternate days?|every \d+ hours?)\b/i;
const FOOD = /\b(before food|after food|with food|empty stomach|before meals?|after meals?|with meals?|before breakfast|after breakfast|after dinner|before dinner|AC|PC)\b/i;
const ROUTE = /\b(oral(?:ly)?|by mouth|sub-?cutaneous(?:ly)?|s\.?c\.?|intramuscular|i\.?m\.?|topical(?:ly)?|inhal(?:ed|ation)|nasal|eye|ear)\b/i;
const DURATION = /\b(?:for|x)\s*(\d+\s*(?:days?|weeks?|months?))\b/i;

/** Map explicit timing words only. "BD" alone does NOT get guessed into morning/evening. */
function explicitSchedule(line: string): MedScheduleEntry[] {
  const out: MedScheduleEntry[] = [];
  const add = (slot: MedTimeSlot) => !out.some((x) => x.slot === slot) && out.push({ slot, time: null });
  const pd = line.match(PATTERN_DOSE);
  if (pd) {
    // Indian prescription convention: morning–afternoon–night(–bedtime)
    if (pd[1] !== "0") add("morning");
    if (pd[2] !== "0") add("afternoon");
    if (pd[3] !== "0") add("evening");
    if (pd[4] !== undefined && pd[4] !== "0") add("bedtime");
  }
  if (/\bempty stomach\b|\bon waking\b|\bearly morning\b/i.test(line)) add("early_morning");
  if (/\bmorning\b|\bbefore breakfast\b|\bafter breakfast\b/i.test(line) && !/early morning/i.test(line)) add("morning");
  if (/\bafternoon\b|\bafter lunch\b|\bbefore lunch\b/i.test(line)) add("afternoon");
  if (/\bevening\b|\bafter dinner\b|\bbefore dinner\b|\bnight\b/i.test(line)) add("evening");
  if (/\bbed ?time\b|\bHS\b|\bat bed\b/.test(line)) add("bedtime");
  return out;
}

export function extractPrescription(text: string): PrescriptionExtraction {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l.length > 2);

  const dateLine = lines.find((l) => /\bdate\b/i.test(l) && parseLooseDate(l).precision === "day");
  const date = parseLooseDate(dateLine ?? lines.slice(0, 15).join(" ")).date;
  const clinicianLine = lines.find((l) => /\bdr\.?\s+[A-Z]/i.test(l));
  const clinician = clinicianLine ? (clinicianLine.match(/\bdr\.?\s+[A-Za-z. ]{2,40}/i)?.[0].trim() ?? null) : null;
  const facilityLine = lines.slice(0, 6).find((l) => /\b(hospital|clinic|centre|center|medical|health)\b/i.test(l));

  const candidates: MedicationCandidate[] = [];
  for (const line of lines) {
    const hasForm = FORM.test(line);
    const hasStrength = STRENGTH.test(line);
    if (!(hasForm && (hasStrength || PATTERN_DOSE.test(line))) && !(hasStrength && PATTERN_DOSE.test(line))) continue;
    const afterForm = line.replace(/^\s*\d+[.)]\s*/, "").replace(FORM, "").trim();
    const nameMatch = afterForm.match(/^([A-Za-z][A-Za-z0-9\- ]{1,40}?)(?=\s+\d|\s*$|\s*\(|\s*[-–])/);
    const name = (nameMatch?.[1] ?? afterForm.split(/\s+/).slice(0, 2).join(" ")).trim();
    if (!name) continue;
    const pd = line.match(PATTERN_DOSE);
    candidates.push({
      rawLine: line,
      name,
      strength: line.match(STRENGTH)?.[1] ?? null,
      dosage: pd ? pd[0] : null,
      frequency: line.match(FREQ)?.[1] ?? (pd ? pd[0] : null),
      route: line.match(ROUTE)?.[1] ?? null,
      foodInstructions: line.match(FOOD)?.[1] ?? null,
      durationText: line.match(DURATION)?.[1] ?? null,
      schedule: explicitSchedule(line),
    });
  }
  return { date, clinician, facility: facilityLine ?? null, candidates };
}
