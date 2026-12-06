"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_PREFERENCES,
  EMPTY_USER_DATA,
  MEASUREMENT_KEYS,
  type CollectionName,
  type DietPlan,
  type MealOption,
  type MeasurementSession,
  type Medication,
  type MedScheduleEntry,
  type Preferences,
  type UserData,
} from "@/types/health";
import { uid } from "@/lib/utils/misc";
import type { Repository } from "./repository";

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!client) {
    client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: true, autoRefreshToken: true },
    });
  }
  return client;
}

const TABLES: Record<CollectionName, string> = {
  weightEntries: "weight_history",
  measurements: "body_measurements",
  dietPlans: "diet_plans",
  mealLogs: "daily_meal_logs",
  prescriptions: "prescriptions",
  medications: "medications",
  workouts: "fitness_records",
  notes: "health_milestones",
  imports: "import_history",
};

const BUCKET = process.env.NEXT_PUBLIC_SUPABASE_BUCKET || "health-documents";

const toSnake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const toCamel = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

function toRow(obj: object): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === "readOnly" || v === undefined) continue;
    row[toSnake(k)] = v;
  }
  return row;
}

function fromRow<T>(row: Record<string, unknown>): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (k === "user_id") continue;
    out[toCamel(k)] = v;
  }
  return out as T;
}

/* ─── Collection-specific shapes ─────────────────────────────────────────── */

function measurementToRow(m: MeasurementSession) {
  const { values, ...rest } = m;
  const row = toRow(rest);
  for (const k of MEASUREMENT_KEYS) row[toSnake(k)] = values[k] ?? null;
  return row;
}

function measurementFromRow(row: Record<string, unknown>): MeasurementSession {
  const base = fromRow<MeasurementSession & Record<string, unknown>>(row);
  const values: MeasurementSession["values"] = {};
  for (const k of MEASUREMENT_KEYS) {
    const v = base[k];
    if (v !== null && v !== undefined) values[k] = Number(v);
    delete (base as Record<string, unknown>)[k];
  }
  return { ...base, values, methods: (base.methods ?? {}) as MeasurementSession["methods"] };
}

/** Production persistence: Supabase Postgres (RLS per user) + private Storage bucket. */
export class SupabaseRepository implements Repository {
  readonly mode = "supabase" as const;
  private sb = getSupabase();

  private async userId(): Promise<string> {
    const { data } = await this.sb.auth.getUser();
    if (!data.user) throw new Error("Not signed in");
    return data.user.id;
  }

  private async select(table: string) {
    const { data, error } = await this.sb.from(table).select("*");
    if (error) throw new Error(`${table}: ${error.message}`);
    return (data ?? []) as Record<string, unknown>[];
  }

  async load(): Promise<UserData> {
    const out: UserData = { ...EMPTY_USER_DATA };
    const [weights, meas, plans, meals, logs, rx, meds, sched, workouts, notes, imports, prefs] = await Promise.all([
      this.select("weight_history"),
      this.select("body_measurements"),
      this.select("diet_plans"),
      this.select("meals"),
      this.select("daily_meal_logs"),
      this.select("prescriptions"),
      this.select("medications"),
      this.select("medication_schedules"),
      this.select("fitness_records"),
      this.select("health_milestones"),
      this.select("import_history"),
      this.select("user_preferences"),
    ]);
    out.weightEntries = weights.map((r) => {
      const w = fromRow<UserData["weightEntries"][number]>(r);
      return { ...w, weightKg: Number(w.weightKg) };
    });
    out.measurements = meas.map(measurementFromRow);
    out.dietPlans = plans.map((r) => {
      const p = fromRow<DietPlan>(r);
      const own = meals.filter((m) => m.plan_id === p.id).map((m) => fromRow<Record<string, unknown>>(m));
      return {
        ...p,
        slots: (p.slots ?? []).map((s) => ({
          ...s,
          options: own
            .filter((m) => m.slot === s.key)
            .sort((a, b) => Number(a.optionIndex) - Number(b.optionIndex))
            .map(
              (m): MealOption => ({
                id: String(m.id),
                slot: s.key,
                index: Number(m.optionIndex),
                name: String(m.name),
                components: (m.components ?? []) as MealOption["components"],
                nutrition: {
                  calories: m.calories == null ? null : Number(m.calories),
                  protein: m.protein == null ? null : Number(m.protein),
                  carbs: m.carbs == null ? null : Number(m.carbs),
                  fat: m.fat == null ? null : Number(m.fat),
                  fibre: m.fibre == null ? null : Number(m.fibre),
                },
                sourceText: (m.sourceText as string) ?? undefined,
              }),
            ),
        })),
      };
    });
    out.mealLogs = logs.map((r) => fromRow(r));
    out.prescriptions = rx.map((r) => fromRow(r));
    out.medications = meds.map((r) => {
      const m = fromRow<Medication>(r);
      return {
        ...m,
        schedule: sched
          .filter((s) => s.medication_id === m.id)
          .map((s) => ({
            slot: s.slot as MedScheduleEntry["slot"],
            time: (s.time as string) ?? null,
            days: Array.isArray(s.days) && s.days.length ? (s.days as NonNullable<MedScheduleEntry["days"]>) : null,
          })),
      };
    });
    out.workouts = workouts.map((r) => fromRow(r));
    out.notes = notes.map((r) => fromRow(r));
    out.imports = imports.map((r) => fromRow(r));
    const p = prefs[0];
    out.preferences = p
      ? { currentPlanId: (p.current_plan_id as string) ?? null, goalWeightKg: p.goal_weight_kg == null ? null : Number(p.goal_weight_kg) }
      : DEFAULT_PREFERENCES;
    return out;
  }

  async upsert<C extends CollectionName>(collection: C, items: UserData[C]): Promise<void> {
    if (!items.length) return;
    const user_id = await this.userId();
    const table = TABLES[collection];
    const withUser = (r: Record<string, unknown>) => ({ ...r, user_id });

    if (collection === "measurements") {
      await this.write(table, (items as MeasurementSession[]).map((m) => withUser(measurementToRow(m))));
      return;
    }
    if (collection === "dietPlans") {
      const plans = items as DietPlan[];
      await this.write(
        table,
        plans.map((p) => withUser(toRow({ ...p, slots: p.slots.map(({ options: _o, ...s }) => s) }))),
      );
      const ids = plans.map((p) => p.id);
      await this.sb.from("meals").delete().in("plan_id", ids);
      const mealRows = plans.flatMap((p) =>
        p.slots.flatMap((s) =>
          s.options.map((o) =>
            withUser({
              id: o.id,
              plan_id: p.id,
              slot: s.key,
              option_index: o.index,
              name: o.name,
              components: o.components,
              ...o.nutrition,
              source_text: o.sourceText ?? null,
            }),
          ),
        ),
      );
      if (mealRows.length) await this.write("meals", mealRows);
      return;
    }
    if (collection === "medications") {
      const meds = items as Medication[];
      await this.write(table, meds.map(({ schedule: _s, ...m }) => withUser(toRow(m))));
      await this.sb.from("medication_schedules").delete().in("medication_id", meds.map((m) => m.id));
      const rows = meds.flatMap((m) => m.schedule.map((s) => withUser({ medication_id: m.id, slot: s.slot, time: s.time, days: s.days?.length ? s.days : null })));
      if (rows.length) await this.write("medication_schedules", rows, "user_id,medication_id,slot");
      return;
    }
    await this.write(table, (items as object[]).map((i) => withUser(toRow(i))));
  }

  private async write(table: string, rows: Record<string, unknown>[], onConflict = "user_id,id") {
    const { error } = await this.sb.from(table).upsert(rows, { onConflict });
    if (error) throw new Error(`${table}: ${error.message}`);
  }

  async remove(collection: CollectionName, ids: string[]): Promise<void> {
    const { error } = await this.sb.from(TABLES[collection]).delete().in("id", ids);
    if (error) throw new Error(error.message);
  }

  async savePreferences(prefs: Preferences): Promise<void> {
    const user_id = await this.userId();
    const { error } = await this.sb.from("user_preferences").upsert(
      { user_id, current_plan_id: prefs.currentPlanId, goal_weight_kg: prefs.goalWeightKg, updated_at: new Date().toISOString() },
      { onConflict: "user_id" },
    );
    if (error) throw new Error(error.message);
  }

  async putDocument(file: File): Promise<string> {
    const user_id = await this.userId();
    const path = `${user_id}/${uid("doc")}-${file.name.replace(/[^\w.\-]+/g, "_")}`;
    const { error } = await this.sb.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (error) throw new Error(`Upload failed: ${error.message}`);
    return path;
  }

  async getDocumentUrl(path: string): Promise<string | null> {
    const { data, error } = await this.sb.storage.from(BUCKET).createSignedUrl(path, 60 * 10);
    return error ? null : data.signedUrl;
  }
}
