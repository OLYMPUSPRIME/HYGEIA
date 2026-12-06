"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Columns2, Upload } from "lucide-react";
import { useHealth } from "@/lib/store/HealthProvider";
import { dayTotals, diffPlans, planOptionCount, rotationFor, type PlanWithMeta } from "@/lib/derive";
import { addDays, formatDate, formatDateLong, inRange } from "@/lib/utils/dates";
import { cn, fmt } from "@/lib/utils/misc";
import { MEAL_SLOT_KEYS, MEAL_SLOT_LABELS, type MealLog, type MealOption, type MealSlot, type MealSlotKey } from "@/types/health";
import { Card, EmptyState, Modal, ProgressBar, SectionTitle, SourceTag } from "@/components/ui/Primitives";
import { MealIcon, FoodJournal } from "@/components/doodles/Illustrations";
import { Sparkle, Star } from "@/components/doodles/Decor";
import { STATUS_STYLE } from "./DietIndex";

const MACROS = [
  { key: "calories", label: "kcal", unit: "" },
  { key: "protein", label: "Protein", unit: "g" },
  { key: "carbs", label: "Carbs", unit: "g" },
  { key: "fat", label: "Fat", unit: "g" },
  { key: "fibre", label: "Fibre", unit: "g" },
] as const;

export function PlanDetail({ planId }: { planId: string }) {
  const { all, today, upsert, setPreferences, toast } = useHealth();
  const plan = all.dietPlans.find((p) => p.id === planId);
  const [date, setDate] = useState(today);
  const [compareSlot, setCompareSlot] = useState<MealSlot | null>(null);

  if (!plan) {
    return (
      <div className="py-16">
        <EmptyState
          title="This plan isn’t in the journal"
          body="It may have been imported in another browser (local mode keeps data per browser), or the link is out of date."
          illustration={<FoodJournal />}
          action={<Link href="/diet" className="btn btn-coral">Back to all plans</Link>}
        />
      </div>
    );
  }

  const prev = plan.previousPlanId ? all.dietPlans.find((p) => p.id === plan.previousPlanId) : null;
  const st = STATUS_STYLE[plan.status];
  const logId = `${date}__${plan.id}`;
  const log = all.mealLogs.find((l) => l.id === logId);
  const totals = dayTotals(plan, log);
  const rotation = rotationFor(date, all.rotation);
  const outside = plan.startDate ? !inRange(date, plan.startDate, plan.endDate ?? plan.startDate) : false;

  async function saveLog(patch: (l: MealLog) => MealLog) {
    const base: MealLog = log ?? { id: logId, date, planId: plan!.id, selections: {}, consumed: {}, updatedAt: "" };
    const next = { ...patch(base), updatedAt: new Date().toISOString() };
    await upsert("mealLogs", [next]);
  }

  async function select(slot: MealSlotKey, opt: MealOption) {
    await saveLog((l) => {
      const same = l.selections[slot] === opt.id;
      const selections = { ...l.selections };
      const consumed = { ...l.consumed };
      if (same) {
        delete selections[slot];
        delete consumed[slot];
      } else {
        selections[slot] = opt.id;
        consumed[slot] = false;
      }
      return { ...l, selections, consumed };
    });
  }

  async function toggleConsumed(slot: MealSlotKey) {
    await saveLog((l) => ({ ...l, consumed: { ...l.consumed, [slot]: !l.consumed[slot] } }));
  }

  return (
    <div className="pt-6">
      <Link href="/diet" className="hand inline-flex items-center gap-1 text-xl hover:underline">
        <ArrowLeft size={18} /> all plans
      </Link>

      {/* ─── Plan header ─── */}
      <header className="relative mt-3 grid gap-6 md:grid-cols-[1.4fr_1fr]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="sticker" style={{ ["--st" as string]: st.bg }}>{st.label}</span>
            <span className="sticker" style={{ ["--st" as string]: "var(--color-coral-soft)" }}>Version {plan.version}</span>
            <SourceTag source={plan.sourceDocument ? `${plan.source.label} · ${plan.sourceDocument}` : plan.source.label} />
          </div>
          <h1 className="display mt-3 text-[clamp(2.2rem,6vw,4.2rem)] font-extrabold uppercase leading-[0.9] tracking-tight">{plan.name}</h1>
          <p className="tabular mt-2 text-lg font-semibold text-ink-soft">
            {plan.startDate ? formatDate(plan.startDate) : plan.dateLabel}
            {plan.endDate ? ` → ${formatDate(plan.endDate)}` : ""}
          </p>
          <dl className="mt-3 space-y-1 text-sm text-ink-soft">
            {plan.preparedFor && <div><dt className="inline font-bold">Prepared for: </dt><dd className="inline">{plan.preparedFor}</dd></div>}
            {plan.coach && <div><dt className="inline font-bold">Coach: </dt><dd className="inline">{plan.coach}</dd></div>}
            {plan.reviewedOn && <div><dt className="inline font-bold">Reviewed: </dt><dd className="inline">{formatDate(plan.reviewedOn)}</dd></div>}
          </dl>
          {plan.complete && (
            <div className="mt-4 flex flex-wrap gap-2">
              {plan.status === "current" ? (
                <button type="button" className="btn btn-sm" onClick={async () => { await setPreferences({ currentPlanId: null }); toast("Plan un-marked as current", "info"); }}>
                  Unmark as current
                </button>
              ) : (
                <button type="button" className="btn btn-sm btn-mint" onClick={async () => { await setPreferences({ currentPlanId: plan.id }); toast(`${plan.name} is now your current plan`); }}>
                  <Check size={16} /> Mark as my current plan
                </button>
              )}
              <Link href="/import?category=diet" className="btn btn-sm btn-ghost"><Upload size={16} /> Upload a newer version</Link>
            </div>
          )}
        </div>
        {plan.complete && (
          <div className="sketch tape relative grid grid-cols-3 gap-2 self-start p-4" style={{ ["--tape" as string]: "var(--color-coral)" }}>
            <Sparkle size={30} className="absolute -left-4 -top-4" />
            {[
              ["kcal/day", plan.targets.calories, ""],
              ["Protein", plan.targets.protein, `g${plan.targets.proteinPct ? ` · ${plan.targets.proteinPct}%` : ""}`],
              ["Carbs", plan.targets.carbs, `g${plan.targets.carbsPct ? ` · ${plan.targets.carbsPct}%` : ""}`],
              ["Fat", plan.targets.fat, `g${plan.targets.fatPct ? ` · ${plan.targets.fatPct}%` : ""}`],
              ["Fibre", plan.targets.fibre, "g+"],
              ["Water", plan.targets.waterL, "L"],
            ].map(([k, v, u]) => (
              <div key={String(k)} className="rounded-xl bg-coral-soft p-2 text-center">
                <p className="display tabular text-2xl font-extrabold leading-none">{v ?? "—"}</p>
                <p className="mt-1 text-[11px] font-bold uppercase text-ink-soft">{k} {v != null ? u : ""}</p>
              </div>
            ))}
          </div>
        )}
      </header>

      {!plan.complete ? (
        <div className="mt-10">
          <Card className="lined">
            <p className="hand text-2xl">notes from this period</p>
            <ul className="mt-3 space-y-2">
              {plan.notes.map((n, i) => (
                <li key={i} className="flex gap-3 leading-8"><Star size={18} className="mt-1.5 shrink-0" />{n}</li>
              ))}
            </ul>
          </Card>
          <p className="notice mt-6">
            The source doesn’t include a full meal chart for this period, so there are no meals to plan here. HYGEIA won’t invent them.
          </p>
        </div>
      ) : (
        <>
          {/* ─── Daily planner ─── */}
          <SectionTitle kicker="pick one option per meal, tick it off when eaten" color="var(--color-coral-soft)">
            Daily meal planner
          </SectionTitle>

          <div className="sketch sticky top-[62px] z-30 mb-6 flex flex-col gap-3 bg-paper p-3 md:flex-row md:items-center md:justify-between md:p-4">
            <div className="flex items-center gap-2">
              <button type="button" className="btn btn-sm" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}><ChevronLeft size={18} /></button>
              <label className="sr-only" htmlFor="plan-date">Date</label>
              <input id="plan-date" type="date" className="field tabular max-w-[11rem]" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
              <button type="button" className="btn btn-sm" aria-label="Next day" onClick={() => setDate(addDays(date, 1))}><ChevronRight size={18} /></button>
              {date !== today && <button type="button" className="btn btn-sm btn-ghost" onClick={() => setDate(today)}>Today</button>}
            </div>
            <div className="text-sm">
              <p className="font-bold">{formatDateLong(date)}</p>
              {rotation && <p className="text-ink-soft">Rotation: <b>{rotation}</b> day</p>}
            </div>
          </div>

          {outside && (
            <p className="notice mb-6">
              {formatDate(date)} is outside this plan’s dates ({formatDate(plan.startDate)}{plan.endDate ? ` – ${formatDate(plan.endDate)}` : ""}). You can still log meals — just know the coach set it for that window.
            </p>
          )}

          <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
            <div className="min-w-0 space-y-10">
              {MEAL_SLOT_KEYS.map((key) => {
                const slot = plan.slots.find((s) => s.key === key);
                if (!slot) {
                  return (key === "evening_snack" || key === "bedtime") ? (
                    <p key={key} className="hand -mt-4 text-lg text-ink-mute">{MEAL_SLOT_LABELS[key]} — not part of this plan</p>
                  ) : null;
                }
                return (
                  <SlotSection
                    key={key}
                    slot={slot}
                    selectedId={log?.selections[key]}
                    consumed={!!log?.consumed[key]}
                    onSelect={(o) => void select(key, o)}
                    onToggleConsumed={() => void toggleConsumed(key)}
                    onCompare={() => setCompareSlot(slot)}
                  />
                );
              })}
            </div>

            {/* ─── Progress sidebar ─── */}
            <aside className="lg:sticky lg:top-[150px] lg:self-start">
              <Card tape="var(--color-sun)">
                <p className="hand text-2xl">today’s tally</p>
                <p className="mt-1 text-sm text-ink-soft">
                  {totals.consumedCount} eaten · {totals.selectedCount} planned · {plan.slots.length} meals
                </p>
                <div className="mt-4 space-y-4">
                  <ProgressBar label="Calories eaten" value={totals.consumed.calories} max={plan.targets.calories} unit="kcal" color="var(--color-coral)" />
                  <ProgressBar label="Protein eaten" value={totals.consumed.protein} max={plan.targets.protein} unit="g" color="var(--color-forest-2)" />
                  <ProgressBar label="Carbs" value={totals.consumed.carbs} max={plan.targets.carbs} unit="g" color="var(--color-sun-deep)" />
                  <ProgressBar label="Fat" value={totals.consumed.fat} max={plan.targets.fat} unit="g" color="var(--color-sky-deep)" />
                  <ProgressBar label="Fibre" value={totals.consumed.fibre} max={plan.targets.fibre} unit="g" color="var(--color-lavender-deep)" />
                </div>
                <div className="mt-5 rounded-xl border-2 border-dashed border-ink/40 p-3 text-sm">
                  <p className="font-bold">If you eat everything selected:</p>
                  <p className="tabular text-ink-soft">
                    {Math.round(totals.planned.calories)} kcal · {Math.round(totals.planned.protein)} g protein · {Math.round(totals.planned.carbs)} g carbs · {Math.round(totals.planned.fat)} g fat
                  </p>
                </div>
              </Card>
            </aside>
          </div>

          {prev && <PlanChanges prev={prev} plan={plan} />}

          {(plan.swapList.length > 0 || plan.portionGuide.length > 0) && (
            <div className="mt-4 grid gap-6 md:grid-cols-2">
              {plan.swapList.length > 0 && (
                <div>
                  <SectionTitle kicker="1-for-1 swaps allowed by the plan" color="var(--color-mint)">Swap list</SectionTitle>
                  <Card>
                    {plan.swapList.map((g) => (
                      <div key={g.group} className="mb-4 last:mb-0">
                        <p className="font-bold">{g.group}</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {g.items.map((it) => (
                            <span key={it} className="rounded-full border-2 border-ink/70 bg-mint-soft px-2.5 py-0.5 text-sm">{it}</span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </Card>
                </div>
              )}
              {plan.portionGuide.length > 0 && (
                <div>
                  <SectionTitle kicker="what a 'katori' means" color="var(--color-sky-soft)">Portion guide</SectionTitle>
                  <Card alt>
                    <ul className="grid grid-cols-2 gap-3">
                      {plan.portionGuide.map((p) => (
                        <li key={p.vessel} className="flex items-center gap-3 rounded-xl border-2 border-ink bg-sky-soft p-3">
                          <span aria-hidden className="text-2xl">{/glass/i.test(p.vessel) ? "🥛" : /cup/i.test(p.vessel) ? "☕" : "🥣"}</span>
                          <span>
                            <b className="block text-sm">{p.vessel}</b>
                            <span className="tabular text-ink-soft">{p.volume}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </Card>
                </div>
              )}
            </div>
          )}

          {plan.notes.length > 0 && (
            <>
              <SectionTitle kicker="straight from the source" color="var(--color-paper-3)">Plan notes</SectionTitle>
              <Card className="lined">
                <ul className="space-y-2 leading-8">
                  {plan.notes.map((n, i) => <li key={i}>✎ {n}</li>)}
                </ul>
              </Card>
            </>
          )}
        </>
      )}

      <CompareModal slot={compareSlot} onClose={() => setCompareSlot(null)} selectedId={compareSlot ? log?.selections[compareSlot.key] : undefined} onSelect={(o) => { if (compareSlot) void select(compareSlot.key, o); setCompareSlot(null); }} />
    </div>
  );
}

function SlotSection({
  slot,
  selectedId,
  consumed,
  onSelect,
  onToggleConsumed,
  onCompare,
}: {
  slot: MealSlot;
  selectedId: string | undefined;
  consumed: boolean;
  onSelect: (o: MealOption) => void;
  onToggleConsumed: () => void;
  onCompare: () => void;
}) {
  const selected = slot.options.find((o) => o.id === selectedId);
  return (
    <section aria-labelledby={`slot-${slot.key}`}>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="-rotate-6"><MealIcon slot={slot.key} size={52} /></div>
        <div className="mr-auto">
          <h3 id={`slot-${slot.key}`} className="display text-2xl font-extrabold uppercase leading-none">{slot.label}</h3>
          <p className="tabular text-sm text-ink-soft">
            {slot.timeWindow ?? "time not specified"}
            {slot.calorieTarget != null ? ` · ~${slot.calorieTarget} kcal allocated` : ""} · {slot.options.length} options
          </p>
        </div>
        {slot.options.length > 1 && (
          <button type="button" className="btn btn-sm" onClick={onCompare}><Columns2 size={16} /> Compare</button>
        )}
        {selected && (
          <button
            type="button"
            className={cn("btn btn-sm", consumed ? "btn-mint" : "btn-sun")}
            aria-pressed={consumed}
            onClick={onToggleConsumed}
          >
            {consumed ? <><Check size={16} /> Eaten</> : "Mark as eaten"}
          </button>
        )}
      </div>
      <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-3 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 xl:grid-cols-3" role="radiogroup" aria-label={`${slot.label} options`}>
        {slot.options.map((o) => (
          <MealCard key={o.id} option={o} selected={o.id === selectedId} consumed={consumed && o.id === selectedId} onSelect={() => onSelect(o)} />
        ))}
      </div>
    </section>
  );
}

function MealCard({ option, selected, consumed, onSelect }: { option: MealOption; selected: boolean; consumed: boolean; onSelect: () => void }) {
  return (
    <motion.button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.98 }}
      className={cn(
        "relative flex w-[82vw] max-w-[320px] shrink-0 snap-start flex-col rounded-[18px_22px_16px_24px/22px_16px_24px_18px] border-[2.5px] border-ink p-4 text-left transition-colors md:w-auto md:max-w-none",
        selected ? "bg-coral-soft shadow-[5px_5px_0_var(--color-ink)]" : "bg-[#fffdf7] shadow-[3px_3px_0_var(--color-ink)]",
      )}
    >
      {selected && (
        <span className="sticker absolute -right-2 -top-3 rotate-6" style={{ ["--st" as string]: consumed ? "var(--color-mint)" : "var(--color-coral)" }}>
          {consumed ? "✓ eaten" : "★ selected"}
        </span>
      )}
      <span className="text-xs font-bold uppercase text-ink-mute">Option {option.index}</span>
      <span className="mt-1 font-bold leading-snug">{option.name}</span>
      <ul className="mt-2 space-y-0.5 text-sm text-ink-soft">
        {option.components.map((c, i) => (
          <li key={i} className="flex justify-between gap-2 border-b border-dotted border-ink/20">
            <span>{c.item}{c.note && <span className="block text-[11px] italic text-ink-mute">({c.note})</span>}</span>
            <span className="tabular shrink-0 font-semibold text-ink">{c.quantity ?? "—"}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-3 grid grid-cols-5 gap-1 text-center">
        {MACROS.map((m) => (
          <div key={m.key} className={cn("rounded-lg py-1", m.key === "calories" ? "bg-sun" : "bg-paper-2")}>
            <dd className="tabular text-sm font-extrabold">{fmt(option.nutrition[m.key])}</dd>
            <dt className="text-[10px] font-bold uppercase text-ink-soft">{m.label}</dt>
          </div>
        ))}
      </dl>
    </motion.button>
  );
}

function CompareModal({ slot, onClose, selectedId, onSelect }: { slot: MealSlot | null; onClose: () => void; selectedId?: string; onSelect: (o: MealOption) => void }) {
  const max = useMemo(() => {
    if (!slot) return {} as Record<string, number>;
    return Object.fromEntries(MACROS.map((m) => [m.key, Math.max(1, ...slot.options.map((o) => o.nutrition[m.key] ?? 0))]));
  }, [slot]);
  return (
    <Modal open={!!slot} onClose={onClose} title={slot ? `Compare · ${slot.label}` : ""} wide>
      {slot && (
        <>
          {slot.calorieTarget != null && (
            <p className="mb-3 text-sm text-ink-soft">The plan allocates about <b>{slot.calorieTarget} kcal</b> to this meal; listed options vary, as in the source.</p>
          )}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-separate border-spacing-y-2 text-sm">
              <caption className="sr-only">Nutrition comparison for {slot.label} options</caption>
              <thead>
                <tr className="text-left text-xs uppercase text-ink-soft">
                  <th scope="col" className="px-2">Option</th>
                  {MACROS.map((m) => <th key={m.key} scope="col" className="px-2">{m.label}{m.unit ? ` (${m.unit})` : ""}</th>)}
                  <th scope="col" className="px-2"><span className="sr-only">Action</span></th>
                </tr>
              </thead>
              <tbody>
                {slot.options.map((o) => {
                  const sel = o.id === selectedId;
                  return (
                    <tr key={o.id} className={sel ? "bg-coral-soft" : "bg-[#fffdf7]"}>
                      <th scope="row" className="rounded-l-xl border-y-2 border-l-2 border-ink px-2 py-2 text-left font-semibold">
                        <span className="text-xs text-ink-mute">#{o.index}</span> {o.name}
                      </th>
                      {MACROS.map((m) => {
                        const v = o.nutrition[m.key];
                        const best = m.key === "protein" || m.key === "fibre" ? v === max[m.key] : false;
                        return (
                          <td key={m.key} className="border-y-2 border-ink px-2 py-2 align-middle">
                            <div className="tabular font-bold">{fmt(v)}{best && <span className="ml-1" title="Highest in this meal">★</span>}</div>
                            <div className="mt-1 h-2 w-full rounded-full bg-paper-3">
                              <div className="h-2 rounded-full" style={{ width: `${((v ?? 0) / max[m.key]) * 100}%`, background: m.key === "calories" ? "var(--color-coral)" : "var(--color-forest-2)" }} />
                            </div>
                          </td>
                        );
                      })}
                      <td className="rounded-r-xl border-y-2 border-r-2 border-ink px-2 py-2">
                        <button type="button" className={cn("btn btn-sm", sel ? "btn-mint" : "")} onClick={() => onSelect(o)}>
                          {sel ? "Selected" : "Choose"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-ink-soft">★ marks the highest protein / fibre in this meal. Bars are scaled within each column.</p>
        </>
      )}
    </Modal>
  );
}

function PlanChanges({ prev, plan }: { prev: PlanWithMeta; plan: PlanWithMeta }) {
  const d = diffPlans(prev, plan);
  const none = !d.targetChanges.length && !d.slotChanges.length && !d.slotsAdded.length && !d.slotsRemoved.length;
  const label = (f: string) => ({ calories: "Calories", protein: "Protein", carbs: "Carbs", fat: "Fat", fibre: "Fibre", waterL: "Water (L)" })[f] ?? f;
  return (
    <>
      <SectionTitle kicker={`compared with v${prev.version}: ${prev.name}`} color="var(--color-lavender-soft)">What changed</SectionTitle>
      <Card>
        {none ? (
          <p>No differences in targets or meal options.</p>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {d.targetChanges.length > 0 && (
              <div>
                <p className="font-bold">Targets</p>
                <ul className="mt-2 space-y-1 text-sm">
                  {d.targetChanges.map((c) => (
                    <li key={c.field} className="tabular">{label(c.field)}: <s className="text-ink-mute">{c.from ?? "—"}</s> → <b>{c.to ?? "—"}</b></li>
                  ))}
                </ul>
              </div>
            )}
            <div>
              {d.slotsAdded.length > 0 && <p className="text-sm"><b>New meals:</b> {d.slotsAdded.join(", ")}</p>}
              {d.slotsRemoved.length > 0 && <p className="text-sm"><b>Removed meals:</b> {d.slotsRemoved.join(", ")}</p>}
              {d.slotChanges.map((c) => (
                <div key={c.slot} className="mt-2 text-sm">
                  <p className="font-bold">{c.label}</p>
                  {c.added.map((a) => <p key={a} className="text-forest">+ {a}</p>)}
                  {c.removed.map((r) => <p key={r} className="text-coral-deep">− {r}</p>)}
                </div>
              ))}
            </div>
          </div>
        )}
        <p className="mt-3 text-xs text-ink-soft">{planOptionCount(prev)} → {planOptionCount(plan)} total meal options. Both versions remain available.</p>
      </Card>
    </>
  );
}
