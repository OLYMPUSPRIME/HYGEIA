"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import { CalendarDays, CircleHelp, CloudSun, Eye, LifeBuoy, Moon, Plus, ShieldAlert, Sun, Sunrise, Sunset, TriangleAlert } from "lucide-react";
import { useHealth } from "@/lib/store/HealthProvider";
import { daysLabel, medView, scheduleBySlot, weekdayOf, type MedView } from "@/lib/derive";
import { formatDate } from "@/lib/utils/dates";
import { cn, UNAVAILABLE, uid } from "@/lib/utils/misc";
import { medicationSchema, issuesToMap } from "@/lib/validation/schemas";
import { MED_TIME_LABELS, MED_TIME_SLOTS, WEEKDAY_LABELS, type MedStatus, type MedTimeSlot, type Medication, type Prescription } from "@/types/health";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, EmptyState, Modal, SectionTitle, Segmented, SourceTag, VerificationBadge } from "@/components/ui/Primitives";
import { PillStrip } from "@/components/doodles/Illustrations";
import { ImportWorkflow } from "@/features/import/ImportWorkflow";

const SLOT_ICON: Record<MedTimeSlot, React.ReactNode> = {
  early_morning: <Sunrise size={22} />,
  morning: <Sun size={22} />,
  afternoon: <CloudSun size={22} />,
  evening: <Sunset size={22} />,
  bedtime: <Moon size={22} />,
};

const STATUS_COLOR: Record<MedStatus, string> = {
  active: "var(--color-mint)",
  completed: "var(--color-sky-soft)",
  discontinued: "var(--color-coral-soft)",
  historical: "var(--color-paper-3)",
};
const PILL_COLORS = ["var(--color-lavender)", "var(--color-coral)", "var(--color-mint)", "var(--color-sun)", "var(--color-sky)"];

type Filter = "all" | MedStatus;

export function MedicationsView() {
  const { all, today, getDocumentUrl, toast } = useHealth();
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<MedView | null>(null);
  const [adding, setAdding] = useState(false);
  const meds = all.medications.map((m) => medView(m, today));
  const shown = meds.filter((m) => filter === "all" || m.status === filter);
  const sched = scheduleBySlot(all.medications, today);
  const activeCount = meds.filter((m) => m.status === "active" && !m.needsReview).length;
  const pockets = Math.max(8, Math.ceil(shown.length / 4) * 4);
  const active = meds.filter((m) => m.status === "active");
  const weekly = active.filter((m) => m.schedule.some((e) => e.days?.length));
  const sos = active.filter((m) => m.asNeeded);
  const unscheduled = active.filter((m) => !m.asNeeded && !m.needsReview && m.schedule.length === 0);
  const lastDose = meds.flatMap((m) => (m.doseLog ?? []).map((d) => ({ m, d }))).sort((a, b) => b.d.date.localeCompare(a.d.date))[0];
  const todayName = WEEKDAY_LABELS[weekdayOf(today)];

  async function viewDoc(rx: Prescription) {
    if (!rx.documentPath) return;
    const url = await getDocumentUrl(rx.documentPath);
    if (url) window.open(url, "_blank", "noopener,noreferrer");
    else toast("Original document isn’t available in this browser/session", "error");
  }

  return (
    <div>
      <PageHeader
        eyebrow="💊 Medications"
        title="My Medication Journey"
        subtitle="Stay Consistent. Stay Informed."
        color="var(--color-lavender)"
        annotation={`${activeCount} active · ${all.prescriptions.filter((p) => p.kind !== "pharmacy_order").length} prescription${all.prescriptions.filter((p) => p.kind !== "pharmacy_order").length === 1 ? "" : "s"} on file`}
        illustration={<PillStrip className="w-full" count={Math.min(8, Math.max(activeCount, 2))} />}
      >
        <a href="#upload-rx" className="btn btn-lavender">Upload a prescription</a>
        <button type="button" className="btn" onClick={() => setAdding(true)}><Plus size={18} /> Add manually</button>
      </PageHeader>

      {all.medicationMeta.length > 0 && (
        <dl className="mb-4 flex flex-wrap gap-x-6 gap-y-1 text-sm">
          {all.medicationMeta.filter((m) => !/record sources|purpose/i.test(m.label)).map((m) => (
            <div key={m.label} className="flex gap-1.5"><dt className="font-bold">{m.label}:</dt><dd className="text-ink-soft">{m.value}</dd></div>
          ))}
        </dl>
      )}
      {all.notices.filter((n) => /medi/i.test(n.file)).map((n, i) => (
        <p key={i} className="notice mb-3 text-sm"><b>From {n.file}:</b> {n.message}</p>
      ))}
      {all.medicationSafety.length > 0 && (
        <div className="mb-3 rounded-2xl border-[2.5px] border-ink bg-coral-soft p-4 shadow-[3px_3px_0_var(--color-ink)]">
          <p className="flex items-center gap-2 font-extrabold"><ShieldAlert size={18} /> Safety notes from your medication record</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{all.medicationSafety.map((s) => <li key={s}>{s}</li>)}</ul>
        </div>
      )}
      {lastDose && (
        <p className="mb-3 text-sm">
          <span className="sticker mr-2" style={{ ["--st" as string]: "var(--color-mint)" }}>Last reported dose</span>
          <b>{lastDose.m.name} {lastDose.d.dose}</b> — {formatDate(lastDose.d.date)}{lastDose.d.timing ? `, ${lastDose.d.timing.toLowerCase()}` : ""} <span className="text-ink-soft">(user-reported)</span>
        </p>
      )}

      {/* ─── Tablet strip ─── */}
      <SectionTitle kicker="each pocket is one medicine — tap to open" color="var(--color-lavender-soft)" action={
        <Segmented<Filter>
          label="Filter by status"
          value={filter}
          onChange={setFilter}
          color="var(--color-lavender)"
          options={[
            { value: "all", label: `All (${meds.length})` },
            { value: "active", label: `Active (${meds.filter((m) => m.status === "active").length})` },
            { value: "completed", label: "Completed" },
            { value: "discontinued", label: "Discontinued" },
            { value: "historical", label: `Historical (${meds.filter((m) => m.status === "historical").length})` },
          ]}
        />
      }>
        Tablet strip
      </SectionTitle>

      <div className="relative mx-auto max-w-5xl">
        <div
          className="relative rounded-[28px_36px_30px_40px/36px_28px_40px_30px] border-[3px] border-ink p-5 shadow-[6px_6px_0_var(--color-ink)] md:p-8"
          style={{ background: "linear-gradient(135deg,#eef1f5 0%,#dfe4ea 45%,#f4f6f9 55%,#d9dee5 100%)" }}
        >
          <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4 md:gap-x-6">
            {Array.from({ length: pockets }).map((_, i) => {
              const m = shown[i];
              if (!m) {
                return (
                  <li key={`empty-${i}`} aria-hidden className="grid h-28 place-items-center rounded-[40%] border-2 border-ink/40 bg-white/40 md:h-32">
                    <svg width="44" height="30" viewBox="0 0 44 30"><path d="M8 18l7-6 5 7 6-9 6 8 5-4" stroke="rgba(31,36,33,.35)" strokeWidth="2.5" fill="none" strokeLinecap="round" /></svg>
                  </li>
                );
              }
              const badge = m.needsReview ? "review" : m.statusUnclear ? "status unclear" : m.status;
              return (
                <li key={m.id}>
                  <motion.button
                    type="button"
                    onClick={() => setOpen(m)}
                    whileHover={{ y: -6, rotate: i % 2 ? 3 : -3 }}
                    whileTap={{ scale: 0.95 }}
                    className={cn(
                      "relative flex h-28 w-full flex-col items-center justify-center gap-1 rounded-[40%] border-[2.5px] border-ink p-2 text-center shadow-[inset_0_-6px_0_rgba(0,0,0,.06),3px_3px_0_var(--color-ink)] md:h-32",
                      m.status === "active" ? "bg-white/95" : "bg-white/60",
                    )}
                    aria-label={`${m.name}${m.strength ? ` ${m.strength}` : ""}, ${badge}${m.verification === "user_reported" ? ", user-reported" : ""}. Open details`}
                  >
                    <span className={cn("h-7 w-16 rounded-full border-[2.5px] border-ink", m.status !== "active" && "opacity-50")} style={{ background: `linear-gradient(90deg, ${PILL_COLORS[i % 5]} 50%, #fffdf7 50%)` }} aria-hidden />
                    <span className="line-clamp-2 text-sm font-extrabold leading-tight">{m.name}</span>
                    <span className="text-[11px] text-ink-soft">{m.strength ?? m.dosage ?? "strength n/a"}</span>
                    <span className="absolute -top-2.5 right-1 rounded-full border-2 border-ink px-1.5 text-[10px] font-bold" style={{ background: m.statusUnclear ? "var(--color-sun-soft)" : STATUS_COLOR[m.status] }}>{badge}</span>
                    {m.verification === "user_reported" && (
                      <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-ink bg-lavender-soft px-1.5 text-[10px] font-bold">user-reported</span>
                    )}
                  </motion.button>
                </li>
              );
            })}
          </ul>
        </div>
        {shown.length === 0 && (
          <div className="mt-6">
            <EmptyState
              title={meds.length ? "No medications with this status" : "The strip is empty"}
              body={meds.length ? "Try another filter." : <>Your history files don’t contain any medication records yet. Upload a prescription to extract it — you’ll review every field before it’s saved.</>}
              action={!meds.length ? <a href="#upload-rx" className="btn btn-lavender">Upload a prescription</a> : undefined}
            />
          </div>
        )}
      </div>

      {/* ─── Daily schedule ─── */}
      <SectionTitle kicker={`${todayName} · only timings your records state`} color="var(--color-sun)">Today’s schedule</SectionTitle>
      <div className="grid gap-4 md:grid-cols-5">
        {MED_TIME_SLOTS.map((slot, i) => (
          <div key={slot} className="sketch-soft relative bg-[#fffdf7] p-4" style={{ transform: `rotate(${[-1, 0.6, -0.4, 0.8, -0.7][i]}deg)` }}>
            <div className="flex items-center gap-2">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-ink bg-lavender-soft">{SLOT_ICON[slot]}</span>
              <h3 className="font-extrabold leading-tight">{MED_TIME_LABELS[slot]}</h3>
            </div>
            <ul className="mt-3 space-y-2">
              {sched[slot].length === 0 && <li className="hand text-lg text-ink-mute">nothing here</li>}
              {sched[slot].map(({ med, time }) => {
                const entry = med.schedule.find((e) => e.slot === slot);
                return (
                  <li key={med.id}>
                    <button type="button" className="w-full rounded-xl border-2 border-ink bg-lavender-soft p-2 text-left text-sm hover:bg-lavender" onClick={() => setOpen(med)}>
                      <b>{med.name}</b> {med.strength && <span className="text-ink-soft">{med.strength}</span>}
                      <span className="block text-xs text-ink-soft">{[daysLabel(entry?.days), time, med.foodInstructions].filter(Boolean).join(" · ") || med.timingText || med.dosage || "dose details unavailable"}</span>
                      {med.cautions.length > 0 && (
                        <span className="mt-1 flex items-start gap-1 text-[11px] font-semibold text-coral-deep"><TriangleAlert size={13} className="mt-px shrink-0" /> {med.cautions.length === 1 ? med.cautions[0].split(" — ")[0].split(".")[0] : `${med.cautions.length} things to confirm`}</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      {meds.some((m) => m.needsReview) && (
        <p className="notice mt-4 text-sm">
          {meds.filter((m) => m.needsReview).map((m) => `${m.name}: ${m.reviewReason}`).join(" · ")} — these are left off today’s schedule until you update them.
        </p>
      )}

      {(weekly.length > 0 || sos.length > 0 || unscheduled.length > 0) && (
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {weekly.length > 0 && (
            <Card className="relative">
              <h3 className="flex items-center gap-2 font-extrabold"><CalendarDays size={18} /> Weekly</h3>
              <ul className="mt-2 space-y-2 text-sm">
                {weekly.map((m) => (
                  <li key={m.id}>
                    <button type="button" className="text-left hover:underline" onClick={() => setOpen(m)}><b>{m.name}</b> {m.strength}</button>
                    <span className="block text-xs text-ink-soft">{m.schedule.map((e) => `${daysLabel(e.days)} · ${MED_TIME_LABELS[e.slot].toLowerCase()}`).join(", ")}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {sos.length > 0 && (
            <Card className="relative">
              <h3 className="flex items-center gap-2 font-extrabold"><LifeBuoy size={18} /> As needed (SOS)</h3>
              <ul className="mt-2 space-y-2 text-sm">
                {sos.map((m) => (
                  <li key={m.id}>
                    <button type="button" className="text-left hover:underline" onClick={() => setOpen(m)}><b>{m.name}</b> {m.strength}</button>
                    <span className="block text-xs text-ink-soft">{m.timingText ?? "As needed"} — never placed in a time slot</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {unscheduled.length > 0 && (
            <Card className="relative">
              <h3 className="flex items-center gap-2 font-extrabold"><CircleHelp size={18} /> Active, timing not stated</h3>
              <ul className="mt-2 space-y-2 text-sm">
                {unscheduled.map((m) => (
                  <li key={m.id}><button type="button" className="text-left hover:underline" onClick={() => setOpen(m)}><b>{m.name}</b></button></li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}

      {/* ─── Questions + checklist ─── */}
      {(all.medicationQuestions.length > 0 || all.medicationWeekly.length > 0) && (
        <div className="mt-2 grid gap-5 md:grid-cols-[1.4fr_1fr]">
          {all.medicationQuestions.length > 0 && (
            <div>
              <SectionTitle kicker="open questions in your record" color="var(--color-sun-soft)">Ask your prescriber</SectionTitle>
              <Card className="lined">
                <ol className="list-decimal space-y-2 pl-5 text-sm leading-6">{all.medicationQuestions.map((q) => <li key={q}>{q}</li>)}</ol>
              </Card>
            </div>
          )}
          {all.medicationWeekly.length > 0 && (
            <div>
              <SectionTitle kicker="from your medication record" color="var(--color-mint)">Weekly checklist</SectionTitle>
              <Card>
                <ul className="space-y-2 text-sm">
                  {all.medicationWeekly.map((c) => (
                    <li key={c} className="flex gap-2"><span aria-hidden className="mt-0.5 inline-block h-4 w-4 shrink-0 rounded border-2 border-ink" />{c}</li>
                  ))}
                </ul>
              </Card>
            </div>
          )}
        </div>
      )}

      {/* ─── Prescriptions ─── */}
      <SectionTitle kicker="prescriptions, orders and notes — newest first" color="var(--color-mint)">Prescription file</SectionTitle>
      <div className="grid gap-5 md:grid-cols-2">
        {[...all.prescriptions].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")).map((rx, i) => (
          <Card key={rx.id} className="relative" tape={i % 2 ? "var(--color-lavender)" : "var(--color-mint)"}>
            <div className="flex flex-wrap items-center gap-2">
              {rx.kind === "pharmacy_order" ? (
                <span className="sticker" style={{ ["--st" as string]: "var(--color-sky-soft)" }}>Pharmacy order — not dosing instructions</span>
              ) : (
                <VerificationBadge v={rx.verification} />
              )}
              <SourceTag source={rx.source} />
            </div>
            <h3 className="display mt-2 text-2xl font-extrabold leading-tight">{rx.title}</h3>
            <p className="tabular text-sm font-semibold text-ink-soft">{rx.date ? formatDate(rx.date) : rx.dateLabel}{rx.clinician ? ` · ${rx.clinician}` : ""}</p>
            {rx.patientDetails && <p className="mt-2 text-xs text-ink-soft"><b>At this visit:</b> {rx.patientDetails}</p>}
            {rx.diagnoses && rx.diagnoses.length > 0 && (
              <div className="mt-3">
                <p className="text-xs font-bold uppercase text-ink-soft">Diagnoses written</p>
                <ul className="mt-1 flex flex-wrap gap-1.5">{rx.diagnoses.map((d) => <li key={d} className="rounded-full border-2 border-ink/70 bg-paper-2 px-2 py-0.5 text-xs">{d}</li>)}</ul>
              </div>
            )}
            {rx.items && rx.items.length > 0 && (
              <div className="mt-3">
                <p className="text-xs font-bold uppercase text-ink-soft">{rx.kind === "pharmacy_order" ? "Items ordered" : "Medicines prescribed"}</p>
                <ul className="mt-1 divide-y divide-dashed divide-ink/25 text-sm">
                  {rx.items.map((it) => (
                    <li key={it.name} className="py-1.5"><b>{it.name}</b>{it.detail && <span className="block text-xs text-ink-soft">{it.detail}</span>}</li>
                  ))}
                </ul>
              </div>
            )}
            {rx.instructions && rx.instructions.length > 0 && (
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer text-xs font-bold uppercase text-ink-soft">Other instructions written ({rx.instructions.length})</summary>
                <ul className="mt-1 list-disc space-y-1 pl-5">{rx.instructions.map((x) => <li key={x}>{x}</li>)}</ul>
              </details>
            )}
            {rx.details && <p className="mt-3 text-sm">{rx.details}</p>}
            {rx.verification === "unknown" && <p className="notice mt-3 text-sm">{UNAVAILABLE}</p>}
            {rx.documentPath ? (
              <button type="button" className="btn btn-sm mt-4" onClick={() => void viewDoc(rx)}><Eye size={16} /> View original {rx.documentName}</button>
            ) : rx.documentName ? (
              <p className="mt-3 text-xs text-ink-mute">Original: {rx.documentName} (not stored in HYGEIA — upload it below to keep a copy)</p>
            ) : null}
          </Card>
        ))}
        {all.notes.filter((n) => n.category === "medication").map((n) => (
          <Card key={n.id} alt className="bg-paper-2">
            <span className="sticker" style={{ ["--st" as string]: "var(--color-sun-soft)" }}>Note — not a prescription</span>
            <h3 className="display mt-2 text-xl font-extrabold">{n.title}</h3>
            <p className="tabular text-sm text-ink-soft">{n.date ? formatDate(n.date, n.date.length === 7 ? "month" : "day") : n.dateLabel}</p>
            <p className="mt-2 text-sm">{n.body}</p>
            <SourceTag source={n.source} className="mt-3" />
          </Card>
        ))}
      </div>

      <div id="upload-rx" className="scroll-mt-24">
        <SectionTitle kicker="PDF, PNG or JPG — text is extracted on your device, you confirm every field" color="var(--color-lavender-soft)">Upload a prescription</SectionTitle>
        <Card>
          <ImportWorkflow lockCategory="prescription" />
        </Card>
      </div>

      <MedDetail med={open} onClose={() => setOpen(null)} />
      <MedForm open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="rounded-xl border-2 border-ink/80 bg-[#fffdf7] p-2.5">
      <dt className="text-[11px] font-bold uppercase text-ink-soft">{label}</dt>
      <dd className={cn("text-sm", !value && "italic text-ink-mute")}>{value || UNAVAILABLE}</dd>
    </div>
  );
}

function MedDetail({ med, onClose }: { med: MedView | null; onClose: () => void }) {
  const { upsert, remove, toast, all } = useHealth();
  if (!med) return <Modal open={false} onClose={onClose} title="">{null}</Modal>;
  const rx = all.prescriptions.find((p) => p.id === med.prescriptionId);
  const scheduleText = med.asNeeded
    ? "As needed (SOS) — not scheduled"
    : med.schedule.map((s) => `${MED_TIME_LABELS[s.slot]}${s.time ? ` ${s.time}` : ""}${s.days?.length ? ` (${daysLabel(s.days)})` : ""}`).join(", ");
  return (
    <Modal open={!!med} onClose={onClose} title={`${med.name}${med.strength ? ` · ${med.strength}` : ""}`} color="var(--color-lavender-soft)" wide>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="sticker" style={{ ["--st" as string]: med.statusUnclear ? "var(--color-sun-soft)" : STATUS_COLOR[med.status] }}>{med.statusUnclear ? `${med.status} · status unclear` : med.status}</span>
        <VerificationBadge v={med.verification} />
        <SourceTag source={med.source} />
      </div>
      {med.needsReview && <p className="notice mb-3">{med.reviewReason}</p>}
      {med.cautions.map((c) => (
        <p key={c} className="mb-2 flex items-start gap-2 rounded-xl border-2 border-coral-deep/60 bg-coral-soft px-3 py-2 text-sm"><TriangleAlert size={16} className="mt-0.5 shrink-0" /> {c}</p>
      ))}
      <dl className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Medicine name" value={med.name} />
        <Field label="Strength / dose" value={med.strength ?? med.dosage} />
        <Field label="Timing as written" value={med.timingText ?? med.frequency} />
        <Field label="Schedule in HYGEIA" value={scheduleText} />
        <Field label="Route" value={med.route} />
        <Field label="Food instructions" value={med.foodInstructions} />
        <Field label="Prescribed date" value={med.prescribedDate && formatDate(med.prescribedDate)} />
        <Field label="Start date" value={med.startDate && formatDate(med.startDate)} />
        <Field label="End date" value={med.endDate && formatDate(med.endDate)} />
        <Field label="Medical indication" value={med.indication} />
        <Field label="Prescribing clinician" value={med.clinician} />
        <Field label="Prescription source" value={rx ? `${rx.title}${rx.date ? ` (${formatDate(rx.date)})` : ""}` : med.prescriptionSource} />
      </dl>
      {med.notes && <p className="mt-3 rounded-xl bg-paper-2 p-3 text-sm">{med.notes}</p>}
      {med.flags && med.flags.length > 0 && (
        <div className="mt-4">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase text-ink-soft"><CircleHelp size={14} /> Ask your prescriber</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">{med.flags.map((f) => <li key={f}>{f}</li>)}</ul>
        </div>
      )}
      {med.doseLog && med.doseLog.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-bold uppercase text-ink-soft">Doses reported as taken</p>
          <ul className="mt-1 space-y-1 text-sm">
            {med.doseLog.map((d) => (
              <li key={d.date}><b>{formatDate(d.date)}</b>{d.dose ? ` · ${d.dose}` : ""}{d.timing ? ` · ${d.timing}` : ""}{d.note && <span className="block text-xs text-ink-soft">{d.note}</span>}</li>
            ))}
          </ul>
        </div>
      )}
      {med.history && med.history.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-bold uppercase text-ink-soft">Record history</p>
          <ol className="mt-2 space-y-2 border-l-2 border-dashed border-ink/40 pl-4 text-sm">
            {med.history.map((h, i) => (
              <li key={i} className="relative">
                <span aria-hidden className="absolute -left-[23px] top-1.5 h-3 w-3 rounded-full border-2 border-ink bg-lavender" />
                <span className="text-xs font-bold text-ink-soft">{h.dateLabel}</span>
                <span className="block">{h.text}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {!med.readOnly && (
        <div className="mt-5 flex flex-wrap items-end gap-3 border-t-2 border-dashed border-ink/30 pt-4">
          <div>
            <label className="label" htmlFor="med-status">Update status</label>
            <select
              id="med-status"
              className="field"
              value={med.status}
              onChange={async (e) => {
                const { needsReview: _n, reviewReason: _r, cautions: _c, ...rest } = med;
                await upsert("medications", [{ ...rest, status: e.target.value as MedStatus }]);
                toast(`${med.name} marked ${e.target.value}`);
                onClose();
              }}
            >
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="discontinued">Discontinued</option>
              <option value="historical">Historical</option>
            </select>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-ghost text-coral-deep"
            onClick={async () => {
              if (!window.confirm(`Delete ${med.name}? This removes the record (the prescription document is kept).`)) return;
              await remove("medications", [med.id]);
              toast(`${med.name} deleted`, "info");
              onClose();
            }}
          >
            Delete record
          </button>
        </div>
      )}
      {med.readOnly && <p className="mt-4 text-xs text-ink-mute">From {med.source.label} (read-only). To change it, update the file, or add a new record manually.</p>}
    </Modal>
  );
}

function MedForm({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { upsert, toast } = useHealth();
  const [v, setV] = useState<Record<string, string>>({ status: "" });
  const [slots, setSlots] = useState<MedTimeSlot[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = medicationSchema.safeParse({ ...v, slots, status: v.status || undefined });
    if (!parsed.success) return setErrors({ ...issuesToMap(parsed.error.issues), ...(v.status ? {} : { status: "Choose a status" }) });
    const d = parsed.data;
    const med: Medication = {
      id: uid("med"),
      prescriptionId: null,
      name: d.name,
      strength: d.strength || null,
      dosage: d.dosage || null,
      frequency: d.frequency || null,
      route: d.route || null,
      prescribedDate: d.prescribedDate || null,
      startDate: d.startDate || null,
      endDate: d.endDate || null,
      foodInstructions: d.foodInstructions || null,
      indication: d.indication || null,
      clinician: d.clinician || null,
      prescriptionSource: d.prescriptionSource || null,
      schedule: d.slots.map((slot) => ({ slot, time: null })),
      status: d.status,
      notes: d.notes || null,
      verification: "user_entered",
      source: { kind: "manual", label: "Manual entry" },
      createdAt: new Date().toISOString(),
    };
    await upsert("medications", [med]);
    toast(`${med.name} added`);
    setV({ status: "" });
    setSlots([]);
    setErrors({});
    onClose();
  }

  const txt = (k: string, label: string, type = "text") => (
    <div>
      <label className="label" htmlFor={`m-${k}`}>{label}</label>
      <input id={`m-${k}`} type={type} className="field" value={v[k] ?? ""} onChange={(e) => setV((s) => ({ ...s, [k]: e.target.value }))} aria-invalid={!!errors[k]} />
      {errors[k] && <p className="mt-1 text-xs font-bold text-coral-deep">{errors[k]}</p>}
    </div>
  );

  return (
    <Modal open={open} onClose={onClose} title="Add a medication" color="var(--color-lavender-soft)" wide>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-sm text-ink-soft">Copy details exactly from your prescription. Leave anything you’re unsure about empty — it will show as “verify original prescription”.</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {txt("name", "Medicine name *")}
          {txt("strength", "Strength (e.g. 500 mg)")}
          {txt("dosage", "Dosage (e.g. 1 tablet)")}
          {txt("frequency", "Frequency (e.g. twice daily)")}
          {txt("route", "Route (e.g. oral)")}
          {txt("foodInstructions", "Food instructions")}
          {txt("prescribedDate", "Prescribed date", "date")}
          {txt("startDate", "Start date", "date")}
          {txt("endDate", "End date", "date")}
          {txt("indication", "Medical indication")}
          {txt("clinician", "Prescribing clinician")}
          {txt("prescriptionSource", "Prescription source")}
          <div>
            <label className="label" htmlFor="m-status">Status *</label>
            <select id="m-status" className="field" value={v.status} onChange={(e) => setV((s) => ({ ...s, status: e.target.value }))} aria-invalid={!!errors.status}>
              <option value="">Choose…</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="discontinued">Discontinued</option>
              <option value="historical">Historical</option>
            </select>
            {errors.status && <p className="mt-1 text-xs font-bold text-coral-deep">{errors.status}</p>}
          </div>
        </div>
        <div>
          <p className="label">Timing — tick only what the prescription states</p>
          <div className="flex flex-wrap gap-2">
            {MED_TIME_SLOTS.map((s) => (
              <button key={s} type="button" className="chip" aria-pressed={slots.includes(s)} style={{ ["--ch" as string]: "var(--color-lavender)", ["--chc" as string]: "var(--color-ink)" }} onClick={() => setSlots((x) => (x.includes(s) ? x.filter((y) => y !== s) : [...x, s]))}>
                {MED_TIME_LABELS[s]}
              </button>
            ))}
          </div>
        </div>
        {txt("notes", "Notes")}
        <button className="btn btn-primary">Save medication</button>
      </form>
    </Modal>
  );
}
