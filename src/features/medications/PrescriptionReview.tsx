"use client";
import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useHealth } from "@/lib/store/HealthProvider";
import { extractPrescription, type MedicationCandidate } from "@/lib/parsers/prescriptionText";
import type { ExtractProgress } from "@/lib/ocr/extractText";
import { MED_TIME_LABELS, MED_TIME_SLOTS, type MedStatus, type MedTimeSlot, type Medication, type Prescription } from "@/types/health";
import { isISODay } from "@/lib/utils/dates";
import { cn, uid } from "@/lib/utils/misc";

interface Draft {
  key: string;
  include: boolean;
  name: string;
  strength: string;
  dosage: string;
  frequency: string;
  route: string;
  foodInstructions: string;
  startDate: string;
  endDate: string;
  indication: string;
  status: MedStatus | "";
  slots: MedTimeSlot[];
  rawLine: string;
}

const fromCandidate = (c: MedicationCandidate): Draft => ({
  key: uid("d"),
  include: true,
  name: c.name,
  strength: c.strength ?? "",
  dosage: c.dosage ?? "",
  frequency: c.frequency ?? "",
  route: c.route ?? "",
  foodInstructions: c.foodInstructions ?? "",
  startDate: "",
  endDate: "",
  indication: "",
  status: "",
  slots: c.schedule.map((s) => s.slot),
  rawLine: c.rawLine,
});

const emptyDraft = (): Draft => ({
  key: uid("d"), include: true, name: "", strength: "", dosage: "", frequency: "", route: "", foodInstructions: "",
  startDate: "", endDate: "", indication: "", status: "", slots: [], rawLine: "",
});

export function PrescriptionReview({ file, onSaved, onCancel }: { file: File; onSaved: (count: number) => Promise<void> | void; onCancel: () => void }) {
  const { all, upsert, putDocument, toast } = useHealth();
  const [progress, setProgress] = useState<ExtractProgress>({ stage: "Starting…", pct: null });
  const [text, setText] = useState<string | null>(null);
  const [method, setMethod] = useState<string>("");
  const [failed, setFailed] = useState<string | null>(null);
  const [meta, setMeta] = useState({ date: "", clinician: "", facility: "", title: "" });
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const previewUrl = useMemo(() => URL.createObjectURL(file), [file]);
  const isImage = file.type.startsWith("image/");
  const duplicate = all.prescriptions.find((p) => p.documentName === file.name);

  useEffect(() => () => URL.revokeObjectURL(previewUrl), [previewUrl]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { extractText } = await import("@/lib/ocr/extractText");
        const res = await extractText(file, (p) => !cancelled && setProgress(p));
        if (cancelled) return;
        setText(res.text);
        setMethod(res.method === "ocr" ? "OCR (Tesseract)" : "PDF text layer");
        const ex = extractPrescription(res.text);
        setMeta({ date: ex.date ?? "", clinician: ex.clinician ?? "", facility: ex.facility ?? "", title: file.name.replace(/\.[^.]+$/, "") });
        setDrafts(ex.candidates.map(fromCandidate));
      } catch (e) {
        if (!cancelled) {
          setFailed(e instanceof Error ? e.message : String(e));
          setText("");
          setMeta((m) => ({ ...m, title: file.name.replace(/\.[^.]+$/, "") }));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [file]);

  const upd = (key: string, patch: Partial<Draft>) => setDrafts((d) => d.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  async function save() {
    const chosen = drafts.filter((d) => d.include);
    const errs: string[] = [];
    if (meta.date && !isISODay(meta.date)) errs.push("Prescription date is not a valid date.");
    chosen.forEach((d, i) => {
      if (d.name.trim().length < 2) errs.push(`Medication ${i + 1}: name is required.`);
      if (!d.status) errs.push(`Medication ${i + 1} (${d.name || "unnamed"}): choose a status — HYGEIA never assumes a prescription is active.`);
      if (d.startDate && d.endDate && d.endDate < d.startDate) errs.push(`Medication ${i + 1}: end date is before start date.`);
    });
    setErrors(errs);
    if (errs.length) return;
    setBusy(true);
    try {
      const path = await putDocument(file); // original document is always preserved
      const now = new Date().toISOString();
      const source = { kind: "ocr" as const, label: `Upload · ${file.name}`, file: file.name };
      const rx: Prescription = {
        id: uid("rx"),
        date: meta.date || null,
        dateLabel: meta.date || "Date not found on document",
        title: meta.title || file.name,
        details: chosen.length ? `${chosen.length} medication(s) confirmed from this document` : "Document stored; no medications confirmed",
        clinician: meta.clinician || null,
        facility: meta.facility || null,
        documentPath: path,
        documentName: file.name,
        documentType: file.type || null,
        extractedText: text,
        verification: "user_entered",
        source,
        createdAt: now,
      };
      const meds: Medication[] = chosen.map((d) => ({
        id: uid("med"),
        prescriptionId: rx.id,
        name: d.name.trim(),
        strength: d.strength || null,
        dosage: d.dosage || null,
        frequency: d.frequency || null,
        route: d.route || null,
        prescribedDate: meta.date || null,
        startDate: d.startDate || null,
        endDate: d.endDate || null,
        foodInstructions: d.foodInstructions || null,
        indication: d.indication || null,
        clinician: meta.clinician || null,
        prescriptionSource: file.name,
        schedule: d.slots.map((slot) => ({ slot, time: null })),
        status: d.status as MedStatus,
        notes: d.rawLine ? `Extracted line: “${d.rawLine}”` : null,
        verification: "user_entered",
        source,
        createdAt: now,
      }));
      await upsert("prescriptions", [rx]);
      if (meds.length) await upsert("medications", meds);
      toast(`Prescription saved${meds.length ? ` with ${meds.length} medication(s)` : ""}`);
      await onSaved(meds.length);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Save failed", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {duplicate && (
        <p className="notice">A document named <b>{file.name}</b> was already uploaded ({duplicate.dateLabel}). Saving will add a second copy — cancel if this is the same prescription.</p>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="sketch-soft overflow-hidden bg-[#fffdf7] p-2">
          {isImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previewUrl} alt={`Uploaded prescription ${file.name}`} className="max-h-[420px] w-full rounded-lg object-contain" />
          ) : (
            <object data={previewUrl} type="application/pdf" className="h-[420px] w-full rounded-lg" aria-label={`Uploaded PDF ${file.name}`}>
              <p className="p-4 text-sm">PDF preview unavailable in this browser.</p>
            </object>
          )}
        </div>
        <div>
          {text === null ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-ink p-6 text-center" role="status">
              <p className="display text-xl font-extrabold">{progress.stage}</p>
              <div className="h-4 w-full max-w-xs overflow-hidden rounded-full border-2 border-ink bg-paper-2">
                <div className={cn("h-full bg-lavender transition-all", progress.pct === null && "w-1/3 animate-pulse")} style={progress.pct !== null ? { width: `${progress.pct}%` } : undefined} />
              </div>
              <p className="text-xs text-ink-soft">Text is read on your device; the file isn’t sent anywhere for OCR.</p>
            </div>
          ) : (
            <div>
              <label className="label" htmlFor="rx-text">Extracted text {method && <span className="font-normal text-ink-mute">· {method}</span>}</label>
              <textarea id="rx-text" className="field h-[360px] font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} />
              {failed && <p className="mt-1 text-xs text-coral-deep">Text extraction failed ({failed}). You can still enter details manually; the original file will be stored.</p>}
              <button
                type="button"
                className="btn btn-sm mt-2"
                onClick={() => {
                  const ex = extractPrescription(text);
                  setDrafts(ex.candidates.map(fromCandidate));
                }}
              >
                Re-scan text for medications
              </button>
            </div>
          )}
        </div>
      </div>

      {text !== null && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {([
              ["title", "Document title"],
              ["date", "Prescription date"],
              ["clinician", "Prescribing clinician"],
              ["facility", "Clinic / hospital"],
            ] as const).map(([k, l]) => (
              <div key={k}>
                <label className="label" htmlFor={`rx-${k}`}>{l}</label>
                <input id={`rx-${k}`} type={k === "date" ? "date" : "text"} className="field" value={meta[k]} onChange={(e) => setMeta((m) => ({ ...m, [k]: e.target.value }))} placeholder={k === "date" ? "" : "Not found — leave blank if unknown"} />
              </div>
            ))}
          </div>

          <div>
            <div className="flex items-center justify-between gap-3">
              <h3 className="display text-xl font-extrabold">Medications to add ({drafts.filter((d) => d.include).length})</h3>
              <button type="button" className="btn btn-sm" onClick={() => setDrafts((d) => [...d, emptyDraft()])}><Plus size={16} /> Add row</button>
            </div>
            <p className="mt-1 text-sm text-ink-soft">
              Each row was suggested from the text and must be checked against the original. Timing slots are only pre-ticked when the document says so explicitly (e.g. “1-0-1”, “at bedtime”).
            </p>
            {drafts.length === 0 && <p className="notice mt-3">No medication lines were recognised. Add rows manually if the document lists medicines, or save just the document.</p>}
            <div className="mt-3 space-y-4">
              {drafts.map((d, i) => (
                <fieldset key={d.key} className={cn("rounded-2xl border-[2.5px] border-ink p-4", d.include ? "bg-lavender-soft" : "bg-paper-2 opacity-60")}>
                  <legend className="flex items-center gap-2 px-1 text-sm font-bold">
                    <input type="checkbox" checked={d.include} onChange={(e) => upd(d.key, { include: e.target.checked })} aria-label={`Include medication ${i + 1}`} className="h-5 w-5 accent-[var(--color-forest)]" />
                    Medication {i + 1}
                  </legend>
                  {d.rawLine && <p className="mb-2 font-mono text-xs text-ink-soft">from: “{d.rawLine}”</p>}
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {([
                      ["name", "Medicine name *"],
                      ["strength", "Strength"],
                      ["dosage", "Dosage"],
                      ["frequency", "Frequency"],
                      ["route", "Route"],
                      ["foodInstructions", "Food instructions"],
                      ["indication", "Indication"],
                    ] as const).map(([k, l]) => (
                      <div key={k}>
                        <label className="label text-xs" htmlFor={`${d.key}-${k}`}>{l}</label>
                        <input id={`${d.key}-${k}`} className="field py-1.5 text-sm" value={d[k]} onChange={(e) => upd(d.key, { [k]: e.target.value })} />
                      </div>
                    ))}
                    <div>
                      <label className="label text-xs" htmlFor={`${d.key}-status`}>Status *</label>
                      <select id={`${d.key}-status`} className="field py-1.5 text-sm" value={d.status} onChange={(e) => upd(d.key, { status: e.target.value as MedStatus })} aria-invalid={!d.status && errors.length > 0}>
                        <option value="">Choose…</option>
                        <option value="active">Active (taking now)</option>
                        <option value="completed">Completed</option>
                        <option value="discontinued">Discontinued</option>
                        <option value="historical">Historical</option>
                      </select>
                    </div>
                    <div>
                      <label className="label text-xs" htmlFor={`${d.key}-start`}>Start date</label>
                      <input id={`${d.key}-start`} type="date" className="field py-1.5 text-sm" value={d.startDate} onChange={(e) => upd(d.key, { startDate: e.target.value })} />
                    </div>
                    <div>
                      <label className="label text-xs" htmlFor={`${d.key}-end`}>End date</label>
                      <input id={`${d.key}-end`} type="date" className="field py-1.5 text-sm" value={d.endDate} onChange={(e) => upd(d.key, { endDate: e.target.value })} />
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold">Timing (only if stated):</span>
                    {MED_TIME_SLOTS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        className="chip text-xs"
                        aria-pressed={d.slots.includes(s)}
                        style={{ ["--ch" as string]: "var(--color-lavender)", ["--chc" as string]: "var(--color-ink)" }}
                        onClick={() => upd(d.key, { slots: d.slots.includes(s) ? d.slots.filter((x) => x !== s) : [...d.slots, s] })}
                      >
                        {MED_TIME_LABELS[s]}
                      </button>
                    ))}
                    <button type="button" className="btn btn-sm btn-ghost ml-auto" onClick={() => setDrafts((x) => x.filter((y) => y.key !== d.key))} aria-label={`Remove medication ${i + 1}`}>
                      <Trash2 size={16} />
                    </button>
                  </div>
                </fieldset>
              ))}
            </div>
          </div>

          {all.prescriptionChecklist.length > 0 && (
            <details className="rounded-2xl border-2 border-dashed border-ink p-3 text-sm">
              <summary className="cursor-pointer font-bold">Checklist: what to capture from a prescription</summary>
              <ul className="mt-2 list-inside list-disc text-ink-soft">{all.prescriptionChecklist.map((c) => <li key={c}>{c}</li>)}</ul>
            </details>
          )}

          {errors.length > 0 && (
            <ul className="notice list-inside list-disc" role="alert">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
          )}

          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()}>
              Confirm & save prescription
            </button>
            <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
          </div>
        </>
      )}
    </div>
  );
}
