"use client";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Upload } from "lucide-react";
import { useHealth } from "@/lib/store/HealthProvider";
import { currentPlan, latestCompletePlan, planOptionCount, rotationFor, type PlanWithMeta } from "@/lib/derive";
import { formatDate } from "@/lib/utils/dates";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, SectionTitle, SourceTag, Reveal } from "@/components/ui/Primitives";
import { FoodJournal } from "@/components/doodles/Illustrations";
import { Leaf, Star } from "@/components/doodles/Decor";

export const STATUS_STYLE: Record<PlanWithMeta["status"], { label: string; bg: string }> = {
  current: { label: "● Current", bg: "var(--color-mint)" },
  historical: { label: "Historical", bg: "var(--color-sky-soft)" },
  archived: { label: "Archived · notes only", bg: "var(--color-paper-3)" },
};

export function DietIndex() {
  const { all, today, setPreferences, toast } = useHealth();
  const plans = [...all.dietPlans].reverse();
  const current = currentPlan(all.dietPlans);
  const latest = latestCompletePlan(all.dietPlans);
  const todayRotation = rotationFor(today, all.rotation);

  return (
    <div>
      <PageHeader
        eyebrow="🥗 Diet plans"
        title="My Food Journey"
        subtitle="Eat Better. Feel Better. Elevate Every Day."
        color="var(--color-coral)"
        annotation={`${all.dietPlans.length} versions on record — none ever overwritten`}
        illustration={<FoodJournal className="w-full" />}
      >
        {latest && (
          <Link href={`/diet/${encodeURIComponent((current ?? latest).id)}`} className="btn btn-coral">
            Open today’s planner <ArrowRight size={18} />
          </Link>
        )}
        <Link href="/import?category=diet" className="btn">
          <Upload size={18} /> Upload a new plan
        </Link>
      </PageHeader>

      {!current && latest && (
        <div className="notice mb-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p>
            <b>No plan is marked as current.</b> The latest full plan, <i>{latest.name}</i>, covered {formatDate(latest.startDate)}
            {latest.endDate ? ` – ${formatDate(latest.endDate)}` : ""}. HYGEIA won’t assume it’s still running — tell it if it is.
          </p>
          <button
            type="button"
            className="btn btn-sm btn-mint shrink-0"
            onClick={async () => {
              await setPreferences({ currentPlanId: latest.id });
              toast(`${latest.name} marked as your current plan`);
            }}
          >
            Yes, I’m still following it
          </button>
        </div>
      )}

      <SectionTitle kicker="every plan, in order" color="var(--color-coral-soft)">
        Plan timeline
      </SectionTitle>

      <ol className="relative mx-auto max-w-5xl">
        {/* hand-drawn spine */}
        <svg className="pointer-events-none absolute left-5 top-0 h-full w-6 md:left-1/2 md:-translate-x-1/2" preserveAspectRatio="none" viewBox="0 0 20 100" aria-hidden>
          <path d="M10 0 C 6 10, 14 20, 10 30 S 6 50, 10 60 S 14 80, 10 100" stroke="var(--color-ink)" strokeWidth="1.2" strokeDasharray="3 3" fill="none" vectorEffect="non-scaling-stroke" />
        </svg>
        {plans.map((p, i) => {
          const left = i % 2 === 0;
          const st = STATUS_STYLE[p.status];
          return (
            <li key={p.id} className={`relative mb-10 pl-14 md:w-1/2 md:pl-0 ${left ? "md:pr-12" : "md:ml-auto md:pl-12"}`}>
              <span
                aria-hidden
                className={`absolute top-6 z-10 grid h-10 w-10 place-items-center rounded-full border-[2.5px] border-ink text-sm font-extrabold shadow-[2px_2px_0_var(--color-ink)] ${left ? "left-0 md:left-auto md:-right-5" : "left-0 md:-left-5"}`}
                style={{ background: p.complete ? "var(--color-coral)" : "var(--color-paper-2)" }}
              >
                v{p.version}
              </span>
              <Reveal delay={0.05}>
                <Link href={`/diet/${encodeURIComponent(p.id)}`} className="group block">
                  <motion.article
                    whileHover={{ y: -4, rotate: 0 }}
                    style={{ rotate: left ? -0.7 : 0.7 }}
                    className={`sketch relative p-5 ${p.complete ? "tape" : ""}`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="sticker" style={{ ["--st" as string]: st.bg }}>{st.label}</span>
                      <SourceTag source={p.sourceDocument ? `${p.source.label} · ${p.sourceDocument}` : p.source.label} />
                    </div>
                    <h3 className="display mt-3 text-2xl font-extrabold leading-tight group-hover:underline group-hover:decoration-wavy group-hover:decoration-coral">
                      {p.name}
                    </h3>
                    <p className="tabular mt-1 text-sm font-semibold text-ink-soft">
                      {p.startDate ? formatDate(p.startDate) : p.dateLabel}
                      {p.endDate ? ` → ${formatDate(p.endDate)}` : p.startDate ? " → end date not recorded" : ""}
                    </p>
                    {p.complete ? (
                      <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                        {[
                          ["kcal / day", p.targets.calories ?? "—"],
                          ["protein", p.targets.protein != null ? `${p.targets.protein} g` : "—"],
                          ["options", planOptionCount(p)],
                        ].map(([k, v]) => (
                          <div key={String(k)} className="rounded-xl border-2 border-ink bg-coral-soft px-2 py-2">
                            <dd className="display tabular text-xl font-extrabold">{v}</dd>
                            <dt className="text-[11px] font-bold uppercase text-ink-soft">{k}</dt>
                          </div>
                        ))}
                      </dl>
                    ) : (
                      <ul className="mt-3 space-y-1 text-sm text-ink-soft">
                        {p.notes.slice(0, 3).map((n, j) => (
                          <li key={j} className="flex gap-2"><span aria-hidden>✎</span>{n}</li>
                        ))}
                        <li className="hand pt-1 text-lg text-ink">no meal chart in the source — notes only</li>
                      </ul>
                    )}
                    {p.coach && <p className="mt-3 text-xs text-ink-soft">Coach: {p.coach}</p>}
                  </motion.article>
                </Link>
              </Reveal>
            </li>
          );
        })}
      </ol>

      {all.rotation.length > 0 && (
        <>
          <SectionTitle kicker="your weekly rhythm (Sept 2026 preference)" color="var(--color-mint)">
            Weekly rotation
          </SectionTitle>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {all.rotation.map((r, i) => {
              const veg = /veg/i.test(r.rotation) && !/non/i.test(r.rotation);
              const isToday = todayRotation !== null && new Date(`${today}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long" }) === r.day;
              return (
                <div
                  key={r.day}
                  className="sketch-soft relative p-3 text-center"
                  style={{ background: veg ? "var(--color-mint-soft)" : "var(--color-coral-soft)", transform: `rotate(${i % 2 ? 1 : -1}deg)` }}
                >
                  {isToday && <span className="sticker absolute -top-3 left-1/2 -translate-x-1/2 text-[10px]">today</span>}
                  <p className="text-xs font-bold uppercase text-ink-soft">{r.day}</p>
                  <p className="display mt-1 text-lg font-extrabold">{r.rotation}</p>
                  <span aria-hidden className="text-xl">{veg ? "🥦" : "🍗"}</span>
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-sm text-ink-soft">
            The source records which <i>kind</i> of day each weekday is, but not which meals “Non-Veg V1/V2” map to — so HYGEIA shows the label without guessing meals.
          </p>
        </>
      )}

      {all.dietPreferences.length > 0 && (
        <>
          <SectionTitle kicker="things you've told your coach" color="var(--color-sun)">
            Preferences & refinements
          </SectionTitle>
          <Card className="lined relative">
            <Leaf size={36} className="absolute -right-3 -top-4" />
            <ul className="space-y-2">
              {all.dietPreferences.map((p, i) => (
                <li key={i} className="flex gap-3 leading-8">
                  <Star size={18} className="mt-1.5 shrink-0" /> {p}
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </div>
  );
}
