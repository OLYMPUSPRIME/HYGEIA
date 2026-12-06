import { z } from "zod";
import { BODY_RANGES } from "@/lib/parsers/body";
import { MEASUREMENT_KEYS, MEASUREMENT_LABELS, MED_TIME_SLOTS, type MeasurementKey } from "@/types/health";
import { isISODay, todayISO } from "@/lib/utils/dates";

const optionalNumber = (label: string, [min, max]: [number, number]) =>
  z
    .union([z.literal(""), z.coerce.number()])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v))
    .refine((v) => v === null || (Number.isFinite(v) && v >= min && v <= max), {
      message: `${label} should be between ${min} and ${max}`,
    });

const dateField = z
  .string()
  .refine(isISODay, "Enter a valid date")
  .refine((d) => d <= todayISO(), "Date can’t be in the future");

export const bodyEntrySchema = z
  .object({
    date: dateField,
    weightKg: optionalNumber("Weight (kg)", BODY_RANGES.weightKg),
    ...(Object.fromEntries(
      MEASUREMENT_KEYS.map((k) => [k, optionalNumber(`${MEASUREMENT_LABELS[k]} (cm)`, BODY_RANGES[k])]),
    ) as Record<MeasurementKey, ReturnType<typeof optionalNumber>>),
    shoulderMethod: z.string().optional(),
    notes: z.string().max(500).optional(),
  })
  .refine((v) => v.weightKg !== null || MEASUREMENT_KEYS.some((k) => v[k] !== null), {
    message: "Enter a weight or at least one measurement",
    path: ["weightKg"],
  });

export type BodyEntryInput = z.input<typeof bodyEntrySchema>;
export type BodyEntry = z.output<typeof bodyEntrySchema>;

export const workoutSchema = z.object({
  date: dateField,
  type: z.string().trim().min(2, "What kind of workout?").max(60),
  durationMin: optionalNumber("Duration (min)", [1, 600]),
  intensity: z.enum(["light", "moderate", "hard", ""]).optional(),
  distanceKm: optionalNumber("Distance (km)", [0, 300]),
  calories: optionalNumber("Calories", [0, 5000]),
  notes: z.string().max(500).optional(),
});

export const medicationSchema = z.object({
  name: z.string().trim().min(2, "Medicine name is required").max(120),
  strength: z.string().max(60).optional(),
  dosage: z.string().max(120).optional(),
  frequency: z.string().max(120).optional(),
  route: z.string().max(60).optional(),
  prescribedDate: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  foodInstructions: z.string().max(200).optional(),
  indication: z.string().max(200).optional(),
  clinician: z.string().max(120).optional(),
  prescriptionSource: z.string().max(200).optional(),
  status: z.enum(["active", "completed", "discontinued", "historical"]),
  slots: z.array(z.enum(MED_TIME_SLOTS)),
  notes: z.string().max(500).optional(),
}).refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, {
  message: "End date must be after the start date",
  path: ["endDate"],
});

export function issuesToMap(issues: z.core.$ZodIssue[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of issues) {
    const k = String(i.path[0] ?? "form");
    if (!out[k]) out[k] = i.message;
  }
  return out;
}
