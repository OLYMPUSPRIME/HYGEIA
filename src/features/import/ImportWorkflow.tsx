"use client";
import { useCallback, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, FileUp, RotateCcw } from "lucide-react";
import { useHealth } from "@/lib/store/HealthProvider";
import { buildPreview, detectCategory, fileKind, type FileKind, type Preview, type Row, type RowAction } from "@/lib/import/pipeline";
import { formatDate } from "@/lib/utils/dates";
import { cn, uid } from "@/lib/utils/misc";
import { MEASUREMENT_KEYS, MEASUREMENT_LABELS, type DietPlan, type ImportCategory, type ImportEntry, type SourceRef } from "@/types/health";
import { planOptionCount } from "@/lib/derive";
import { PrescriptionReview } from "@/features/medications/PrescriptionReview";

const CATEGORY_LABEL: Record<ImportCategory, string> = {
  body: "Body measurements & weight",
  diet: "Diet plan",
  prescription: "Prescription",
  fitness: "Fitness records",
};

const ACCEPT: Record<ImportCategory | "all", string> = {
  all: ".md,.markdown,.txt,.csv,.json,.pdf,.png,.jpg,.jpeg",
  body: ".md,.markdown,.txt,.csv,.json",
  diet: ".md,.markdown,.txt,.json",
  fitness: ".csv,.json",
  prescription: ".pdf,.png,.jpg,.jpeg",
};

type Step = "upload" | "preview" | "done";

function StepDots({ step, category }: { step: Step; category: ImportCategory | null }) {
  // The nine steps of the import workflow; preview covers extract → display → validate → duplicates, then waits on confirm.
  const steps = ["Upload", "Detect type", "Extract", "Display", "Validate", "Duplicates", "Confirm", "Save", "Refresh"];
  const idx = step === "upload" ? 0 : step === "preview" ? (category ? 6 : 1) : 8;
  return (
    <ol className="mb-5 flex flex-wrap gap-1.5 text-[11px] font-bold uppercase" aria-label="Import progress">
      {steps.map((s, i) => (
        <li key={s} className={cn("rounded-full border-2 border-ink px-2 py-0.5", i <= idx ? "bg-ink text-paper" : "bg-paper-2 text-ink-soft")} aria-current={i === idx ? "step" : undefined}>
          {i + 1}. {s}
        </li>
      ))}
    </ol>
  );
}

export function ImportWorkflow({ lockCategory, compact }: { lockCategory?: ImportCategory; compact?: boolean }) {
  const { all, upsert, toast } = useHealth();
  const [step, setStep] = useState<Step>("upload");
  const [file, setFile] = useState<File | null>(null);
  const [kind, setKind] = useState<FileKind>("unknown");
  const [text, setText] = useState<string | null>(null);
  const [category, setCategory] = useState<ImportCategory | null>(lockCategory ?? null);
  const [reason, setReason] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportEntry | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const source = useCallback((f: File): SourceRef => ({ kind: "import", label: `Import · ${f.name}`, file: f.name }), []);

  const reset = () => {
    setStep("upload");
    setFile(null);
    setText(null);
    setPreview(null);
    setError(null);
    setResult(null);
    setCategory(lockCategory ?? null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const runPreview = useCallback(
    (f: File, k: FileKind, t: string | null, cat: ImportCategory | null) => {
      setError(null);
      setPreview(null);
      if (!cat || cat === "prescription") return;
      if (k === "pdf" || k === "image") {
        setError(`${CATEGORY_LABEL[cat]} can’t be read from a ${k.toUpperCase()} automatically. Please upload Markdown${cat === "diet" ? " or JSON" : ", CSV or JSON"}.`);
        return;
      }
      try {
        setPreview(
          buildPreview(cat, k, t ?? "", source(f), {
            weightEntries: all.weightEntries,
            measurements: all.measurements,
            dietPlans: all.dietPlans,
            workouts: all.workouts,
          }),
        );
      } catch (e) {
        setError(`Couldn’t read this file: ${e instanceof Error ? e.message : String(e)}`);
      }
    },
    [all, source],
  );

  async function onFile(f: File) {
    reset();
    const k = fileKind(f.name, f.type);
    if (k === "unknown") {
      setError("Unsupported file type. Use MD, CSV, JSON, PDF, PNG or JPG.");
      return;
    }
    if (f.size > 20 * 1024 * 1024) {
      setError("That file is over 20 MB.");
      return;
    }
    const t = k === "pdf" || k === "image" ? null : await f.text();
    const det = detectCategory(f.name, k, t);
    const cat = lockCategory ?? det.category;
    setFile(f);
    setKind(k);
    setText(t);
    setCategory(cat);
    setReason(lockCategory ? `Importing into ${CATEGORY_LABEL[lockCategory]}.` : det.reason);
    setStep("preview");
    runPreview(f, k, t, cat);
  }

  function setAction<T>(list: "weights" | "sessions" | "plans" | "workouts", i: number, action: RowAction) {
    setPreview((p) => {
      if (!p) return p;
      const copy = { ...p } as Record<string, unknown>;
      const rows = [...(copy[list] as Row<T>[])];
      rows[i] = { ...rows[i], action };
      copy[list] = rows;
      return copy as unknown as Preview;
    });
  }

  async function logImport(entry: Omit<ImportEntry, "id" | "importedAt" | "filename">) {
    const e: ImportEntry = { id: uid("imp"), importedAt: new Date().toISOString(), filename: file?.name ?? "unknown", ...entry };
    await upsert("imports", [e]);
    setResult(e);
    setStep("done");
    return e;
  }

  async function confirm() {
    if (!preview || !file) return;
    setBusy(true);
    try {
      let added = 0;
      let replaced = 0;
      let skipped = 0;
      const pick = <T extends { id: string }>(rows: Row<T>[]) => {
        const out: T[] = [];
        for (const r of rows) {
          if (r.action === "skip") {
            skipped++;
            continue;
          }
          if (r.action === "replace" && r.existingId && !r.existingReadOnly) {
            replaced++;
            out.push({ ...r.record, id: r.existingId });
          } else {
            added++;
            out.push({ ...r.record, id: uid("rec") });
          }
        }
        return out;
      };
      if (preview.category === "body") {
        const w = pick(preview.weights);
        const s = pick(preview.sessions);
        if (w.length) await upsert("weightEntries", w);
        if (s.length) await upsert("measurements", s);
      } else if (preview.category === "diet") {
        const plans = pick(preview.plans).map((p: DietPlan) => {
          const id = uid("plan");
          return { ...p, id, slots: p.slots.map((s) => ({ ...s, options: s.options.map((o) => ({ ...o, id: `${id}__${s.key}__${o.index}` })) })) };
        });
        if (plans.length) await upsert("dietPlans", plans);
      } else {
        const w = pick(preview.workouts);
        if (w.length) await upsert("workouts", w);
      }
      const e = await logImport({
        category: preview.category,
        added,
        replaced,
        duplicatesSkipped: skipped,
        status: added + replaced === 0 ? "cancelled" : skipped ? "partial" : "completed",
        message: preview.skipped.length ? `${preview.skipped.length} row(s) could not be read` : undefined,
      });
      toast(`Imported ${e.added + e.replaced} record(s) from ${file.name}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      await logImport({ category: preview.category, added: 0, replaced: 0, duplicatesSkipped: 0, status: "failed", message: String(err) }).catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {!compact && <StepDots step={step} category={category} />}

      <AnimatePresence mode="wait">
        {step === "upload" && (
          <motion.div key="up" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void onFile(f);
              }}
              className={cn(
                "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-[24px_30px_22px_34px/30px_22px_34px_24px] border-[3px] border-dashed border-ink px-6 py-10 text-center transition-colors",
                dragOver ? "bg-sun-soft" : "bg-[#fffdf7] hover:bg-paper-2",
              )}
            >
              <motion.span animate={dragOver ? { rotate: [0, -8, 8, 0], scale: 1.1 } : {}} className="grid h-16 w-16 place-items-center rounded-full border-[2.5px] border-ink bg-sun shadow-[3px_3px_0_var(--color-ink)]">
                <FileUp size={28} />
              </motion.span>
              <span className="display text-xl font-extrabold">Drop a file here, or tap to choose</span>
              <span className="text-sm text-ink-soft">
                {lockCategory ? `${CATEGORY_LABEL[lockCategory]}: ${ACCEPT[lockCategory].replaceAll(",", " ")}` : "MD · CSV · JSON · PDF · PNG · JPG (max 20 MB)"}
              </span>
              <input
                ref={inputRef}
                type="file"
                className="sr-only"
                accept={ACCEPT[lockCategory ?? "all"]}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void onFile(f);
                }}
              />
            </label>
            {error && <p className="notice mt-3" role="alert">{error}</p>}
          </motion.div>
        )}

        {step === "preview" && file && (
          <motion.div key="pv" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-5">
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-ink bg-paper-2 p-3">
              <span className="text-2xl" aria-hidden>{kind === "pdf" ? "📄" : kind === "image" ? "🖼️" : kind === "csv" ? "📊" : kind === "json" ? "🧾" : "📝"}</span>
              <div className="mr-auto min-w-0">
                <p className="truncate font-bold">{file.name}</p>
                <p className="text-xs text-ink-soft">{(file.size / 1024).toFixed(1)} KB · {kind.toUpperCase()} · {reason}</p>
              </div>
              {!lockCategory && (
                <div>
                  <label className="label sr-only" htmlFor="imp-cat">Data category</label>
                  <select
                    id="imp-cat"
                    className="field py-1"
                    value={category ?? ""}
                    onChange={(e) => {
                      const c = (e.target.value || null) as ImportCategory | null;
                      setCategory(c);
                      runPreview(file, kind, text, c);
                    }}
                  >
                    <option value="">Choose type…</option>
                    {(Object.keys(CATEGORY_LABEL) as ImportCategory[]).map((c) => (
                      <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
                    ))}
                  </select>
                </div>
              )}
              <button type="button" className="btn btn-sm btn-ghost" onClick={reset}><RotateCcw size={16} /> Start over</button>
            </div>

            {!category && <p className="notice">Pick what this file contains so HYGEIA knows how to read it.</p>}
            {error && <p className="notice" role="alert">{error}</p>}

            {category === "prescription" && (
              <PrescriptionReview
                file={file}
                onSaved={async (n) => {
                  await logImport({ category: "prescription", added: n, replaced: 0, duplicatesSkipped: 0, status: "completed" });
                }}
                onCancel={reset}
              />
            )}

            {preview && <PreviewTables preview={preview} setAction={setAction} />}

            {preview && (
              <div className="sticky bottom-20 z-20 flex flex-wrap items-center gap-3 rounded-2xl border-[2.5px] border-ink bg-paper p-3 shadow-[4px_4px_0_var(--color-ink)] lg:bottom-4">
                <p className="mr-auto text-sm">
                  <b>Nothing is saved until you confirm.</b> Existing records are never overwritten unless you choose “Replace”.
                </p>
                <button type="button" className="btn btn-ghost" onClick={reset}>Cancel</button>
                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void confirm()}>
                  <Check size={18} /> Confirm & save
                </button>
              </div>
            )}
          </motion.div>
        )}

        {step === "done" && result && (
          <motion.div key="done" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="sketch-soft bg-mint-soft p-6 text-center">
            <p className="display text-3xl font-extrabold">Saved! ✓</p>
            <p className="mt-2">
              {result.added} added · {result.replaced} replaced · {result.duplicatesSkipped} skipped
            </p>
            <p className="hand mt-1 text-xl">charts & pages are already updated</p>
            <button type="button" className="btn btn-sun mt-4" onClick={reset}>Import another file</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function StatusPill({ status }: { status: Row<unknown>["status"] }) {
  const m = {
    new: ["New", "var(--color-mint)"],
    duplicate: ["Duplicate", "var(--color-paper-3)"],
    conflict: ["Conflict", "var(--color-coral-soft)"],
    new_version: ["New version", "var(--color-sky-soft)"],
  }[status];
  return <span className="inline-block rounded-full border-2 border-ink px-2 py-0.5 text-[11px] font-bold" style={{ background: m[1] }}>{m[0]}</span>;
}

function ActionSelect({ row, onChange }: { row: Row<unknown>; onChange: (a: RowAction) => void }) {
  const opts: [RowAction, string][] =
    row.status === "new" || row.status === "new_version"
      ? [["add", "Add"], ["skip", "Skip"]]
      : [
          ["skip", "Skip"],
          ["keep_both", "Keep both"],
          ...(row.existingId && !row.existingReadOnly && row.status === "conflict" ? ([["replace", "Replace mine"]] as [RowAction, string][]) : []),
        ];
  return (
    <select className="field min-h-[36px] py-1 text-sm" value={row.action} onChange={(e) => onChange(e.target.value as RowAction)} aria-label="Action">
      {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

function PreviewTables({ preview, setAction }: { preview: Preview; setAction: (list: "weights" | "sessions" | "plans" | "workouts", i: number, a: RowAction) => void }) {
  const counts = (rows: Row<unknown>[]) => `${rows.filter((r) => r.status === "new" || r.status === "new_version").length} new · ${rows.filter((r) => r.status === "duplicate").length} duplicate · ${rows.filter((r) => r.status === "conflict").length} conflict`;
  return (
    <div className="space-y-6">
      {preview.category === "body" && (
        <>
          {preview.weights.length > 0 && (
            <section>
              <h3 className="display text-xl font-extrabold">Weigh-ins <span className="text-sm font-semibold text-ink-soft">({counts(preview.weights)})</span></h3>
              <div className="mt-2 max-h-[360px] overflow-auto rounded-xl border-2 border-ink">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-paper-2 text-left text-xs uppercase"><tr><th className="p-2">Date</th><th className="p-2">Weight</th><th className="p-2">Status</th><th className="p-2">Note</th><th className="p-2">Action</th></tr></thead>
                  <tbody>
                    {preview.weights.map((r, i) => (
                      <tr key={i} className="border-t border-ink/15">
                        <td className="tabular p-2">{formatDate(r.record.date, r.record.datePrecision)}</td>
                        <td className="tabular p-2 font-bold">{r.record.weightKg} kg</td>
                        <td className="p-2"><StatusPill status={r.status} /></td>
                        <td className="p-2 text-ink-soft">{r.note}</td>
                        <td className="p-2"><ActionSelect row={r} onChange={(a) => setAction("weights", i, a)} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          {preview.sessions.length > 0 && (
            <section>
              <h3 className="display text-xl font-extrabold">Measurement sessions <span className="text-sm font-semibold text-ink-soft">({counts(preview.sessions)})</span></h3>
              <div className="mt-2 overflow-auto rounded-xl border-2 border-ink">
                <table className="w-full text-sm">
                  <thead className="bg-paper-2 text-left text-xs uppercase"><tr><th className="p-2">Date</th><th className="p-2">Values (cm)</th><th className="p-2">Status</th><th className="p-2">Action</th></tr></thead>
                  <tbody>
                    {preview.sessions.map((r, i) => (
                      <tr key={i} className="border-t border-ink/15 align-top">
                        <td className="tabular p-2">{formatDate(r.record.date)}{r.record.status === "invalidated" && <span className="block text-xs text-coral-deep">invalidated</span>}</td>
                        <td className="tabular p-2 text-xs">{MEASUREMENT_KEYS.filter((k) => r.record.values[k] != null).map((k) => `${MEASUREMENT_LABELS[k]} ${r.record.values[k]}`).join(" · ")}</td>
                        <td className="p-2"><StatusPill status={r.status} /><p className="mt-1 text-xs text-ink-soft">{r.note}</p></td>
                        <td className="p-2"><ActionSelect row={r} onChange={(a) => setAction("sessions", i, a)} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
      {preview.category === "diet" &&
        preview.plans.map((r, i) => (
          <section key={i} className="rounded-2xl border-2 border-ink bg-[#fffdf7] p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="display mr-auto text-xl font-extrabold">{r.record.name}</h3>
              <StatusPill status={r.status} />
              <ActionSelect row={r} onChange={(a) => setAction("plans", i, a)} />
            </div>
            <p className="text-sm text-ink-soft">{r.note}</p>
            <p className="tabular mt-1 text-sm">
              {r.record.startDate ? formatDate(r.record.startDate) : r.record.dateLabel}{r.record.endDate ? ` → ${formatDate(r.record.endDate)}` : ""} · {r.record.targets.calories ?? "?"} kcal · {r.record.targets.protein ?? "?"} g protein · {planOptionCount(r.record)} options
            </p>
            <ul className="mt-2 flex flex-wrap gap-1.5 text-xs">
              {r.record.slots.map((s) => <li key={s.key} className="rounded-full border border-ink/50 px-2 py-0.5">{s.label}: {s.options.length}</li>)}
            </ul>
          </section>
        ))}
      {preview.category === "fitness" && preview.workouts.length > 0 && (
        <section>
          <h3 className="display text-xl font-extrabold">Workouts <span className="text-sm font-semibold text-ink-soft">({counts(preview.workouts)})</span></h3>
          <div className="mt-2 max-h-[360px] overflow-auto rounded-xl border-2 border-ink">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-paper-2 text-left text-xs uppercase"><tr><th className="p-2">Date</th><th className="p-2">Type</th><th className="p-2">Duration</th><th className="p-2">Status</th><th className="p-2">Action</th></tr></thead>
              <tbody>
                {preview.workouts.map((r, i) => (
                  <tr key={i} className="border-t border-ink/15">
                    <td className="tabular p-2">{formatDate(r.record.date)}</td>
                    <td className="p-2 font-bold">{r.record.type}</td>
                    <td className="tabular p-2">{r.record.durationMin ? `${r.record.durationMin} min` : "—"}</td>
                    <td className="p-2"><StatusPill status={r.status} /></td>
                    <td className="p-2"><ActionSelect row={r} onChange={(a) => setAction("workouts", i, a)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {preview.skipped.length > 0 && (
        <details className="notice">
          <summary className="cursor-pointer font-bold">{preview.skipped.length} row(s) couldn’t be read and will be ignored</summary>
          <ul className="mt-2 list-inside list-disc text-xs">
            {preview.skipped.slice(0, 30).map((s, i) => <li key={i}>{s.reason}</li>)}
          </ul>
        </details>
      )}
      {((preview.category === "body" && !preview.weights.length && !preview.sessions.length) ||
        (preview.category === "diet" && !preview.plans.length) ||
        (preview.category === "fitness" && !preview.workouts.length)) && <p className="notice">No importable records found in this file.</p>}
    </div>
  );
}
