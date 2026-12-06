/* ──────────────────────────────────────────────────────────────
   HYGEIA domain types
   Every record carries a `source` so the UI can always say where a
   number came from, and a verification flag so sample / superseded /
   unverified values are never presented as confirmed facts.
   ────────────────────────────────────────────────────────────── */

export type DatePrecision = "day" | "month" | "unknown";

export type Verification =
  | "confirmed"
  | "user_entered"
  | "imported"
  | "historical_unverified"
  /** Stated by the user (e.g. a dose change) but not confirmed by a newer written prescription */
  | "user_reported"
  | "superseded"
  | "invalidated"
  | "unknown";

export type SourceKind = "seed" | "manual" | "import" | "ocr";

export interface SourceRef {
  kind: SourceKind;
  /** Human readable, e.g. "data/Body.md" or "Manual entry" */
  label: string;
  /** Original filename for imports */
  file?: string;
}

interface BaseRecord {
  id: string;
  source: SourceRef;
  createdAt: string;
  /** Records parsed from /data/*.md are read-only in the UI. */
  readOnly?: boolean;
}

/* ─── Body ─────────────────────────────────────────────────── */

/** Union of the fields in the brief and the fields actually tracked in data/Body.md. */
export const MEASUREMENT_KEYS = [
  "headCm",
  "shoulderCm",
  "chestCm",
  "waistCm",
  "abdomenCm",
  "highHipCm",
  "hipCm",
  "thighCm",
  "waistToKneeCm",
  "kneeCm",
  "ankleCm",
] as const;

export type MeasurementKey = (typeof MEASUREMENT_KEYS)[number];

export const MEASUREMENT_LABELS: Record<MeasurementKey, string> = {
  headCm: "Head",
  shoulderCm: "Shoulder",
  chestCm: "Chest",
  waistCm: "Waist",
  abdomenCm: "Abdomen",
  highHipCm: "High Hip",
  hipCm: "Hip",
  thighCm: "Thigh",
  waistToKneeCm: "Waist to Knee",
  kneeCm: "Knee",
  ankleCm: "Ankle",
};

export type Measurements = Partial<Record<MeasurementKey, number | null>>;

export interface WeightEntry extends BaseRecord {
  /** YYYY-MM-DD, or YYYY-MM when only the month is known */
  date: string;
  datePrecision: DatePrecision;
  weightKg: number;
  notes?: string | null;
  verification: Verification;
  /** false → kept for history, excluded from progress maths and default charts */
  includeInProgress: boolean;
}

export type SessionStatus = "reliable" | "invalidated" | "unverified";

export interface MeasurementSession extends BaseRecord {
  date: string;
  datePrecision: DatePrecision;
  unit: "cm";
  values: Measurements;
  /** e.g. { shoulderCm: "front_only" } — different methods are never compared */
  methods: Partial<Record<MeasurementKey, string>>;
  status: SessionStatus;
  includeInProgress: boolean;
  notes?: string | null;
}

/* ─── Diet ─────────────────────────────────────────────────── */

export const MEAL_SLOT_KEYS = [
  "early_breakfast",
  "breakfast",
  "mid_morning",
  "lunch",
  "evening_snack",
  "dinner",
  "bedtime",
] as const;

export type MealSlotKey = (typeof MEAL_SLOT_KEYS)[number];

export const MEAL_SLOT_LABELS: Record<MealSlotKey, string> = {
  early_breakfast: "Early Breakfast",
  breakfast: "Breakfast",
  mid_morning: "Mid-Morning Snack",
  lunch: "Lunch",
  evening_snack: "Evening Snack",
  dinner: "Dinner",
  bedtime: "Bedtime",
};

export interface NutritionFacts {
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  fibre: number | null;
}

export interface MealComponent {
  item: string;
  quantity: string | null;
  note?: string | null;
}

export interface MealOption {
  id: string;
  slot: MealSlotKey;
  index: number;
  name: string;
  components: MealComponent[];
  nutrition: NutritionFacts;
  /** The raw line from the source, kept for traceability */
  sourceText?: string;
}

export interface MealSlot {
  key: MealSlotKey;
  label: string;
  timeWindow: string | null;
  calorieTarget: number | null;
  options: MealOption[];
}

export interface DailyTargets {
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  fibre: number | null;
  waterL: number | null;
  proteinPct?: number | null;
  carbsPct?: number | null;
  fatPct?: number | null;
}

export type PlanStatus = "current" | "historical" | "archived";

export interface SwapGroup {
  group: string;
  items: string[];
}

export interface PortionGuide {
  vessel: string;
  volume: string;
}

export interface DietPlan extends BaseRecord {
  name: string;
  /** Free text from the source, e.g. "2026-10-07 to 2026-10-13" */
  dateLabel: string;
  startDate: string | null;
  endDate: string | null;
  sourceDocument: string | null;
  coach: string | null;
  preparedFor: string | null;
  reviewedOn: string | null;
  notes: string[];
  targets: DailyTargets;
  slots: MealSlot[];
  swapList: SwapGroup[];
  portionGuide: PortionGuide[];
  /** true when the plan has a meal chart (options); false for partial records */
  complete: boolean;
  /** user may archive a plan explicitly */
  archived?: boolean;
}

export interface RotationDay {
  day: string;
  rotation: string;
}

export interface MealLog {
  /** `${date}__${planId}` */
  id: string;
  date: string;
  planId: string;
  selections: Partial<Record<MealSlotKey, string>>;
  consumed: Partial<Record<MealSlotKey, boolean>>;
  updatedAt: string;
}

/* ─── Medications ──────────────────────────────────────────── */

export const MED_TIME_SLOTS = ["early_morning", "morning", "afternoon", "evening", "bedtime"] as const;
export type MedTimeSlot = (typeof MED_TIME_SLOTS)[number];

export const MED_TIME_LABELS: Record<MedTimeSlot, string> = {
  early_morning: "Early Morning",
  morning: "Morning",
  afternoon: "Afternoon",
  evening: "Evening / Night",
  bedtime: "Bedtime",
};

export type MedStatus = "active" | "completed" | "discontinued" | "historical";

export const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type Weekday = (typeof WEEKDAYS)[number];
export const WEEKDAY_LABELS: Record<Weekday, string> = { sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday" };

export interface MedScheduleEntry {
  slot: MedTimeSlot;
  time: string | null;
  /** Days of the week this applies to; omitted / empty = every day */
  days?: Weekday[] | null;
}

/** A dose the user reported as taken. */
export interface MedDose {
  date: string;
  dose: string | null;
  timing: string | null;
  note: string | null;
}

/** One line of a medicine's record history (e.g. how each prescription listed it). */
export interface MedHistoryEntry {
  date: string | null;
  dateLabel: string;
  text: string;
}

export interface Medication extends BaseRecord {
  prescriptionId: string | null;
  name: string;
  strength: string | null;
  dosage: string | null;
  frequency: string | null;
  route: string | null;
  prescribedDate: string | null;
  startDate: string | null;
  endDate: string | null;
  foodInstructions: string | null;
  indication: string | null;
  clinician: string | null;
  prescriptionSource: string | null;
  /** Only filled when the prescription explicitly supports that timing */
  schedule: MedScheduleEntry[];
  status: MedStatus;
  notes: string | null;
  verification: Verification;
  /** Timing exactly as written in the source, e.g. "Sunday morning, after breakfast; weekly" */
  timingText?: string | null;
  /** SOS / as-needed: never placed in a time slot */
  asNeeded?: boolean;
  /** The source says the current status is unclear */
  statusUnclear?: boolean;
  /** Course length stated with the prescription (days), used only to raise a reminder */
  courseDays?: number | null;
  /** Open questions / conflicts to clarify with the prescriber */
  flags?: string[];
  doseLog?: MedDose[];
  history?: MedHistoryEntry[];
}

export interface Prescription extends BaseRecord {
  date: string | null;
  dateLabel: string;
  title: string;
  details: string | null;
  clinician: string | null;
  facility: string | null;
  /** key of the original document in local storage / Supabase Storage */
  documentPath: string | null;
  documentName: string | null;
  documentType: string | null;
  extractedText: string | null;
  verification: Verification;
  /** "pharmacy_order" = an order/receipt, not dosing instructions */
  kind?: "prescription" | "pharmacy_order";
  /** Patient details as written on the document (e.g. weight/BMI at that visit) */
  patientDetails?: string | null;
  diagnoses?: string[];
  instructions?: string[];
  /** Line items for pharmacy orders */
  items?: { name: string; detail: string | null }[];
  /** When the Rx date itself is unknown: the date it was referenced (timeline placement only) */
  referencedOn?: string | null;
}

/* ─── Fitness ──────────────────────────────────────────────── */

export type Intensity = "light" | "moderate" | "hard";

export interface Workout extends BaseRecord {
  date: string;
  type: string;
  durationMin: number | null;
  intensity: Intensity | null;
  distanceKm: number | null;
  calories: number | null;
  notes: string | null;
}

/* ─── History / notes ──────────────────────────────────────── */

export type HistoryCategory = "diet" | "body" | "medication" | "fitness" | "general";

export interface HealthNote extends BaseRecord {
  date: string | null;
  dateLabel?: string;
  category: HistoryCategory;
  title: string;
  body: string;
  kind?: "note" | "milestone";
}

/* ─── Import ───────────────────────────────────────────────── */

export type ImportCategory = "body" | "diet" | "prescription" | "fitness";

export interface ImportEntry {
  id: string;
  filename: string;
  importedAt: string;
  category: ImportCategory;
  added: number;
  duplicatesSkipped: number;
  replaced: number;
  status: "completed" | "partial" | "cancelled" | "failed";
  message?: string;
}

/* ─── Preferences ──────────────────────────────────────────── */

export interface Preferences {
  /** Diet plan the user explicitly marked as current */
  currentPlanId: string | null;
  goalWeightKg: number | null;
}

export const DEFAULT_PREFERENCES: Preferences = {
  currentPlanId: null,
  goalWeightKg: null,
};

/* ─── Bundles ──────────────────────────────────────────────── */

export interface SourceNotice {
  file: string;
  message: string;
}

/** Everything parsed from the historical /data/*.md files. Read-only. */
export interface SeedData {
  generatedAt: string;
  files: { name: string; found: boolean }[];
  notices: SourceNotice[];
  weightEntries: WeightEntry[];
  /** Target weight stated in the source file, if any */
  targetWeightKg: number | null;
  measurements: MeasurementSession[];
  bodyRules: string[];
  dietPlans: DietPlan[];
  rotation: RotationDay[];
  dietPreferences: string[];
  prescriptions: Prescription[];
  medications: Medication[];
  notes: HealthNote[];
  prescriptionChecklist: string[];
  /** Medication-file extras: questions to ask, safety notes, weekly overview, header facts */
  medicationQuestions: string[];
  medicationSafety: string[];
  medicationWeekly: string[];
  medicationMeta: { label: string; value: string }[];
}

/** Everything the user added through the app. Persisted. */
export interface UserData {
  weightEntries: WeightEntry[];
  measurements: MeasurementSession[];
  dietPlans: DietPlan[];
  mealLogs: MealLog[];
  prescriptions: Prescription[];
  medications: Medication[];
  workouts: Workout[];
  notes: HealthNote[];
  imports: ImportEntry[];
  preferences: Preferences;
}

export type CollectionName = Exclude<keyof UserData, "preferences">;

export const EMPTY_USER_DATA: UserData = {
  weightEntries: [],
  measurements: [],
  dietPlans: [],
  mealLogs: [],
  prescriptions: [],
  medications: [],
  workouts: [],
  notes: [],
  imports: [],
  preferences: DEFAULT_PREFERENCES,
};
