"use client";
import { useState } from "react";
import { useHealth } from "@/lib/store/HealthProvider";
import { bodyEntrySchema, issuesToMap } from "@/lib/validation/schemas";
import { MEASUREMENT_KEYS, MEASUREMENT_LABELS, type MeasurementKey, type MeasurementSession, type WeightEntry } from "@/types/health";
import { formatDate } from "@/lib/utils/dates";
import { uid } from "@/lib/utils/misc";

type Values = Record<string, string>;

const SITE_HINT: Partial<Record<MeasurementKey, string>> = {
  shoulderCm: "around both shoulders, or note the method",
  abdomenCm: "at the navel",
  waistCm: "narrowest point",
  highHipCm: "top of hip bones",
  hipCm: "widest point of seat",
  thighCm: "fullest part",
};

export function MeasurementForm() {
  const { today, upsert, toast, all } = useHealth();
  const [v, setV] = useState<Values>({ date: today, shoulderMethod: "full_circumference" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState<null | { weight?: WeightEntry; session?: MeasurementSession; dupWeight?: WeightEntry; dupSession?: MeasurementSession }>(null);
  const [busy, setBusy] = useState(false);

  const set = (k: string, val: string) => setV((s) => ({ ...s, [k]: val }));

  function build() {
    const parsed = bodyEntrySchema.safeParse(v);
    if (!parsed.success) {
      setErrors(issuesToMap(parsed.error.issues));
      return null;
    }
    setErrors({});
    const d = parsed.data;
    const now = new Date().toISOString();
    const source = { kind: "manual" as const, label: "Manual entry" };
    const weight: WeightEntry | undefined =
      d.weightKg !== null
        ? { id: uid("w"), date: d.date, datePrecision: "day", weightKg: d.weightKg, notes: d.notes || null, verification: "user_entered", includeInProgress: true, source, createdAt: now }
        : undefined;
    const values = Object.fromEntries(MEASUREMENT_KEYS.filter((k) => d[k] !== null).map((k) => [k, d[k]]));
    const session: MeasurementSession | undefined = Object.keys(values).length
      ? {
          id: uid("m"),
          date: d.date,
          datePrecision: "day",
          unit: "cm",
          values,
          methods: d.shoulderCm !== null && d.shoulderMethod ? { shoulderCm: d.shoulderMethod } : {},
          status: "reliable",
          includeInProgress: true,
          notes: d.notes || null,
          source,
          createdAt: now,
        }
      : undefined;
    return { weight, session };
  }

  async function save(rec: { weight?: WeightEntry; session?: MeasurementSession }, replace?: { weightId?: string; sessionId?: string }) {
    setBusy(true);
    try {
      if (rec.weight) await upsert("weightEntries", [replace?.weightId ? { ...rec.weight, id: replace.weightId } : rec.weight]);
      if (rec.session) await upsert("measurements", [replace?.sessionId ? { ...rec.session, id: replace.sessionId } : rec.session]);
      toast(`Saved ${[rec.weight && "weigh-in", rec.session && "measurements"].filter(Boolean).join(" + ")} for ${formatDate((rec.weight ?? rec.session)!.date)}`);
      setV({ date: today, shoulderMethod: v.shoulderMethod });
      setConfirm(null);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn’t save", "error");
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const rec = build();
    if (!rec) return;
    const date = (rec.weight ?? rec.session)!.date;
    const dupWeight = rec.weight ? all.weightEntries.find((w) => w.date === date) : undefined;
    const dupSession = rec.session ? all.measurements.find((m) => m.date === date) : undefined;
    if (dupWeight || dupSession) {
      setConfirm({ ...rec, dupWeight, dupSession });
      return;
    }
    await save(rec);
  }

  const field = (k: string, label: string, unit: string, hint?: string) => (
    <div key={k}>
      <label className="label" htmlFor={`f-${k}`}>
        {label} <span className="font-normal text-ink-mute">({unit})</span>
      </label>
      <input
        id={`f-${k}`}
        className="field tabular"
        inputMode="decimal"
        type="number"
        step="0.1"
        value={v[k] ?? ""}
        onChange={(e) => set(k, e.target.value)}
        aria-invalid={!!errors[k]}
        aria-describedby={errors[k] ? `e-${k}` : hint ? `h-${k}` : undefined}
      />
      {errors[k] ? (
        <p id={`e-${k}`} className="mt-1 text-xs font-bold text-coral-deep">{errors[k]}</p>
      ) : hint ? (
        <p id={`h-${k}`} className="mt-1 text-[11px] text-ink-mute">{hint}</p>
      ) : null}
    </div>
  );

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="f-date">Date</label>
          <input id="f-date" type="date" max={today} className="field tabular" value={v.date ?? ""} onChange={(e) => set("date", e.target.value)} aria-invalid={!!errors.date} />
          {errors.date && <p className="mt-1 text-xs font-bold text-coral-deep">{errors.date}</p>}
        </div>
        {field("weightKg", "Weight", "kg", "same time of day helps")}
      </div>
      <fieldset>
        <legend className="hand mb-2 text-xl">circumferences — fill only what you measured</legend>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {MEASUREMENT_KEYS.map((k) => field(k, MEASUREMENT_LABELS[k], "cm", SITE_HINT[k]))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="f-sm">Shoulder method</label>
          <select id="f-sm" className="field" value={v.shoulderMethod} onChange={(e) => set("shoulderMethod", e.target.value)}>
            <option value="full_circumference">Full circumference</option>
            <option value="front_only">Front only</option>
          </select>
          <p className="mt-1 text-[11px] text-ink-mute">Different methods are never compared with each other.</p>
        </div>
        <div>
          <label className="label" htmlFor="f-notes">Notes</label>
          <input id="f-notes" className="field" value={v.notes ?? ""} onChange={(e) => set("notes", e.target.value)} placeholder="e.g. morning, before breakfast" />
        </div>
      </div>
      {errors.form && <p className="notice" role="alert">{errors.form}</p>}

      {confirm ? (
        <div className="notice space-y-3" role="alertdialog" aria-label="Existing record for this date">
          <p className="font-bold">There’s already a record for {formatDate((confirm.weight ?? confirm.session)!.date)}:</p>
          <ul className="list-inside list-disc text-sm">
            {confirm.dupWeight && <li>Weight {confirm.dupWeight.weightKg} kg ({confirm.dupWeight.source.label}{confirm.dupWeight.readOnly ? ", read-only history" : ""})</li>}
            {confirm.dupSession && <li>Measurement session ({confirm.dupSession.source.label}{confirm.dupSession.readOnly ? ", read-only history" : ""})</li>}
          </ul>
          <div className="flex flex-wrap gap-2">
            {((confirm.dupWeight && !confirm.dupWeight.readOnly) || (confirm.dupSession && !confirm.dupSession.readOnly)) && (
              <button
                type="button"
                className="btn btn-sm btn-sun"
                disabled={busy}
                onClick={() =>
                  void save(confirm, {
                    weightId: confirm.dupWeight && !confirm.dupWeight.readOnly ? confirm.dupWeight.id : undefined,
                    sessionId: confirm.dupSession && !confirm.dupSession.readOnly ? confirm.dupSession.id : undefined,
                  })
                }
              >
                Replace my entry for that day
              </button>
            )}
            <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void save(confirm)}>
              Keep both
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setConfirm(null)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button type="submit" className="btn btn-primary" disabled={busy}>
          Save entry
        </button>
      )}
    </form>
  );
}
