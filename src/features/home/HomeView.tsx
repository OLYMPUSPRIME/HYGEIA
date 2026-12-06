"use client";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useHealth } from "@/lib/store/HealthProvider";
import {
  compareMeasurements,
  currentPlan,
  fitnessStats,
  latestCompletePlan,
  medView,
  nextMedication,
  planOptionCount,
  scheduleBySlot,
} from "@/lib/derive";
import { formatDate } from "@/lib/utils/dates";
import { fmt, signed } from "@/lib/utils/misc";
import { MED_TIME_LABELS, MED_TIME_SLOTS } from "@/types/health";
import { HeroClimb } from "@/components/doodles/HeroClimb";
import { BodyTape, Dumbbells, FoodJournal, Notebook, PillStrip } from "@/components/doodles/Illustrations";
import { CurvyArrow, Heart, Leaf, Sparkle, Squiggle, Star } from "@/components/doodles/Decor";
import { Reveal } from "@/components/ui/Primitives";

function motivation(lost: number | null, remaining: number | null, goal: number | null): string {
  if (lost === null) return "Every journey starts with a single entry. Log your first weigh-in!";
  if (remaining !== null && remaining <= 0) return `Goal reached — ${goal} kg! Time to set the next summit. 🏔️`;
  if (remaining !== null && remaining <= 2) return `${fmt(lost, "kg")} down and only ${fmt(remaining, "kg")} to go. The summit is right there!`;
  if (lost >= 10) return `${fmt(lost, "kg")} lighter. That's double digits of pure consistency.`;
  if (lost > 0) return `${fmt(lost, "kg")} down — small steps, stronger every day.`;
  return "Progress isn't always linear. Keep showing up.";
}

export function HomeView() {
  const { all, ws, today } = useHealth();
  const comps = compareMeasurements(all.measurements);
  const latestSession = [...all.measurements].reverse().find((m) => m.includeInProgress);
  const waist = comps.find((c) => c.key === "waistCm");
  const plan = currentPlan(all.dietPlans);
  const fallbackPlan = plan ?? latestCompletePlan(all.dietPlans);
  const meds = all.medications.map((m) => medView(m, today));
  const active = meds.filter((m) => m.status === "active" && !m.needsReview);
  const sched = scheduleBySlot(all.medications, today);
  const next = nextMedication(all.medications);
  const fs = fitnessStats(all.workouts, today);
  const lost = ws.change !== null ? -ws.change : null;

  return (
    <div>
      {/* ─── HERO ─────────────────────────────────────────── */}
      <section className="relative grid items-center gap-6 pt-6 md:pt-10 lg:grid-cols-[1.05fr_1fr]">
        <div className="relative">
          <motion.p initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="hand text-2xl text-forest md:text-3xl">
            my health journal ✎
          </motion.p>
          <h1 className="display relative select-none text-[clamp(4.2rem,15vw,10rem)] font-extrabold leading-[0.82] tracking-[-0.04em]" aria-label="HYGEIA">
            {"HYGEIA".split("").map((ch, i) => (
              <motion.span
                key={i}
                className="inline-block"
                initial={{ y: 60, opacity: 0, rotate: i % 2 ? 8 : -8 }}
                animate={{ y: 0, opacity: 1, rotate: 0 }}
                whileHover={{ y: -8, rotate: i % 2 ? 6 : -6, color: ["var(--color-coral)", "var(--color-forest)", "var(--color-sky-deep)", "var(--color-lavender-deep)", "var(--color-sun-deep)", "var(--color-coral-deep)"][i] }}
                transition={{ type: "spring", stiffness: 200, damping: 12, delay: i * 0.06 }}
                aria-hidden
              >
                {ch}
              </motion.span>
            ))}
          </h1>
          <div className="mt-3 flex items-center gap-3">
            <span className="display -rotate-2 rounded-lg border-[2.5px] border-ink bg-coral px-3 py-1 text-xl font-extrabold tracking-[0.2em] shadow-[3px_3px_0_var(--color-ink)] md:text-2xl">
              ELEVATE NOW
            </span>
            <Squiggle size={90} className="text-forest" />
          </div>
          <p className="mt-6 max-w-lg text-lg font-medium text-ink-soft">
            A healthier you. A brighter tomorrow. Your weight, measurements, meals, medications and movement — sketched into one living journal.
          </p>

          {/* motivational sticky note */}
          <motion.div
            initial={{ rotate: 0, opacity: 0, y: 10 }}
            animate={{ rotate: -2, opacity: 1, y: 0 }}
            transition={{ delay: 0.6 }}
            className="tape relative mt-8 max-w-md border-[2.5px] border-ink bg-sun-soft p-4 shadow-[4px_4px_0_var(--color-ink)]"
            style={{ ["--tape" as string]: "var(--color-mint)" }}
          >
            <p className="hand text-2xl leading-snug md:text-[1.7rem]">“{motivation(lost, ws.remaining, ws.goal)}”</p>
          </motion.div>
          <Star size={34} className="absolute right-4 top-0 hidden animate-float md:block" />
        </div>

        <div className="relative">
          <div className="sketch sketch-alt relative overflow-hidden bg-[#fffdf7] p-2 md:p-4">
            <HeroClimb
              progress={ws.progressToGoal}
              startLabel={ws.start ? `${ws.start.weightKg} kg` : "—"}
              goalLabel={ws.goal !== null ? `${ws.goal} kg` : "set a goal"}
              currentLabel={ws.current ? `${ws.current.weightKg} kg` : "no weigh-ins yet"}
            />
          </div>
          <Sparkle size={40} className="absolute -left-4 -top-4 animate-float" />
          <Leaf size={36} className="absolute -bottom-4 right-8 animate-float" style={{ ["--r" as string]: "-20deg" }} />
        </div>
      </section>

      {/* ─── SNAPSHOT STICKERS ───────────────────────────── */}
      <section aria-label="Today's snapshot" className="mt-14 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
        {[
          {
            label: "Current weight",
            value: ws.current ? fmt(ws.current.weightKg) : "—",
            unit: ws.current ? "kg" : "",
            hint: ws.current ? `${formatDate(ws.current.date, ws.current.datePrecision)} · ${lost !== null ? signed(-lost, "kg", 2) : ""} total` : "No weigh-ins yet",
            bg: "var(--color-sky-soft)",
            href: "/body",
          },
          {
            label: "Latest measurements",
            value: waist?.current != null ? fmt(waist.current) : "—",
            unit: waist?.current != null ? "cm waist" : "",
            hint: latestSession ? `${formatDate(latestSession.date)} · ${Object.values(latestSession.values).filter((v) => v != null).length} sites` : "Not recorded yet",
            bg: "var(--color-mint-soft)",
            href: "/body",
          },
          {
            label: plan ? "Current diet plan" : "Latest diet plan",
            value: fallbackPlan ? `${fallbackPlan.targets.calories ?? "?"}` : "—",
            unit: fallbackPlan ? "kcal/day" : "",
            hint: fallbackPlan ? `${fallbackPlan.name}${plan ? "" : " · not marked current"}` : "No plan yet",
            bg: "var(--color-coral-soft)",
            href: fallbackPlan ? `/diet/${encodeURIComponent(fallbackPlan.id)}` : "/diet",
          },
          {
            label: "Today's medications",
            value: String(active.length),
            unit: active.length === 1 ? "active med" : "active meds",
            hint: next ? `Next: ${next.med.name} · ${MED_TIME_LABELS[next.slot]}` : active.length ? "Nothing else scheduled today" : "No verified active medications",
            bg: "var(--color-lavender-soft)",
            href: "/medications",
          },
          {
            label: "Fitness",
            value: String(fs.last30),
            unit: "workouts / 30d",
            hint: fs.total ? `Streak ${fs.currentStreak}d · best ${fs.longestStreak}d` : "Log your first workout",
            bg: "var(--color-sun-soft)",
            href: "/fitness",
          },
        ].map((s, i) => (
          <Reveal key={s.label} delay={i * 0.06}>
            <Link href={s.href} className="sketch-soft lift block h-full p-4" style={{ background: s.bg, transform: `rotate(${[-1.2, 0.8, -0.6, 1, -0.8][i]}deg)` }}>
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-soft">{s.label}</p>
              <p className="display tabular mt-1 text-3xl font-extrabold leading-none md:text-4xl">
                {s.value}
                {s.unit && <span className="ml-1 text-sm font-bold text-ink-soft">{s.unit}</span>}
              </p>
              <p className="mt-2 line-clamp-2 text-sm text-ink-soft">{s.hint}</p>
            </Link>
          </Reveal>
        ))}
      </section>

      {/* ─── CATEGORY CARDS ──────────────────────────────── */}
      <div className="mt-20 flex items-end gap-3">
        <h2 className="display text-4xl font-extrabold uppercase tracking-tight md:text-5xl">
          <span className="marker" style={{ ["--mk" as string]: "var(--color-mint)" }}>Open a chapter</span>
        </h2>
        <CurvyArrow size={70} className="mb-[-28px] hidden rotate-12 md:block" />
      </div>

      <div className="mt-10 grid gap-8 md:grid-cols-2 lg:grid-cols-6">
        <CategoryCard
          href="/diet"
          title="Diet Plans"
          emoji="🥗"
          color="var(--color-coral)"
          soft="var(--color-coral-soft)"
          illustration={<FoodJournal className="w-full" />}
          className="lg:col-span-3"
          rotate={-0.8}
          rows={
            fallbackPlan
              ? [
                  ["Plan", `${fallbackPlan.name}${plan ? " (current)" : ""}`],
                  ["Daily calories", `${fallbackPlan.targets.calories ?? "—"} kcal`],
                  ["Protein target", `${fallbackPlan.targets.protein ?? "—"} g`],
                  ["Meal options", String(planOptionCount(fallbackPlan))],
                  ["Schedule", fallbackPlan.slots.map((s) => s.timeWindow?.split(/[–-]/)[0]?.trim()).filter(Boolean).join(" · ") || "—"],
                ]
              : [["Plans", "None yet — import one"]]
          }
        />
        <CategoryCard
          href="/body"
          title="Body Measurements"
          emoji="📏"
          color="var(--color-sky)"
          soft="var(--color-sky-soft)"
          illustration={<BodyTape className="w-full" />}
          className="lg:col-span-3"
          rotate={0.8}
          rows={[
            ["Current weight", ws.current ? `${ws.current.weightKg} kg` : "—"],
            ["Starting weight", ws.start ? `${ws.start.weightKg} kg` : "—"],
            ["Total change", ws.change !== null ? signed(ws.change, "kg", 2) : "—"],
            ["Latest waist", waist?.current != null ? `${waist.current} cm${waist.comparable && waist.diff !== null ? ` (${signed(waist.diff, "cm")})` : ""}` : "—"],
            ["Last measured", latestSession ? formatDate(latestSession.date) : "—"],
          ]}
        />
        <CategoryCard
          href="/medications"
          title="Medications"
          emoji="💊"
          color="var(--color-lavender)"
          soft="var(--color-lavender-soft)"
          illustration={<PillStrip className="w-full" count={Math.max(active.length, 0) || 3} />}
          className="lg:col-span-2"
          stacked
          rotate={-0.6}
          rows={[
            ["Active medications", String(active.length)],
            ["Next dose", next ? `${next.med.name} · ${next.time ?? MED_TIME_LABELS[next.slot]}` : "Not applicable"],
            [
              "Daily schedule",
              MED_TIME_SLOTS.filter((s) => sched[s].length).map((s) => `${MED_TIME_LABELS[s]} (${sched[s].length})`).join(", ") || "Nothing scheduled",
            ],
            ["Prescriptions on file", String(all.prescriptions.length)],
          ]}
        />
        <CategoryCard
          href="/fitness"
          title="Fitness"
          emoji="🏋️"
          color="var(--color-sun)"
          soft="var(--color-sun-soft)"
          illustration={<Dumbbells className="w-full" />}
          className="lg:col-span-2"
          stacked
          rotate={0.7}
          rows={[
            ["Consistency", fs.consistencyPct !== null ? `${fs.consistencyPct}% of weeks active` : "No workouts yet"],
            ["Workouts logged", String(fs.total)],
            ["Last 30 days", `${fs.last30} sessions`],
            ["Achievements", `${ws.milestones.length} weight milestones`],
          ]}
        />
        <CategoryCard
          href="/history"
          title="Health History"
          emoji="🩺"
          color="var(--color-mint)"
          soft="var(--color-mint-soft)"
          illustration={<Notebook className="w-full" />}
          className="md:col-span-2 lg:col-span-2"
          stacked
          rotate={-0.5}
          rows={[
            ["Prescriptions", `${all.prescriptions.length} on record`],
            ["Diet plan versions", String(all.dietPlans.length)],
            ["Weigh-ins", String(all.weightEntries.length)],
            ["Milestones", ws.milestones.map((m) => `${m.kgLost} kg`).join(", ") || "—"],
          ]}
        />
      </div>

      <div className="mt-16 flex flex-col items-center gap-3 text-center">
        <Heart size={44} className="animate-float" />
        <p className="hand text-3xl">new numbers? new prescription? new plan?</p>
        <Link href="/import" className="btn btn-sun">
          Add new health data <ArrowRight size={18} />
        </Link>
      </div>
    </div>
  );
}

function CategoryCard({
  href,
  title,
  emoji,
  color,
  soft,
  illustration,
  rows,
  className,
  rotate,
  stacked,
}: {
  stacked?: boolean;
  href: string;
  title: string;
  emoji: string;
  color: string;
  soft: string;
  illustration: React.ReactNode;
  rows: [string, string][];
  className?: string;
  rotate: number;
}) {
  return (
    <Reveal className={className}>
      <Link href={href} className="group block h-full" aria-label={`${title}: open chapter`}>
        <motion.article
          whileHover={{ rotate: 0, y: -6 }}
          style={{ rotate }}
          transition={{ type: "spring", stiffness: 250, damping: 18 }}
          className="sketch tape relative flex h-full flex-col overflow-visible p-5 md:p-6"
        >
          <span aria-hidden className="absolute -right-3 -top-4 grid h-12 w-12 place-items-center rounded-full border-[2.5px] border-ink text-2xl shadow-[2px_2px_0_var(--color-ink)] transition-transform group-hover:rotate-12 group-hover:scale-110" style={{ background: color }}>
            {emoji}
          </span>
          <div className={`grid items-center gap-4 sm:grid-cols-[1fr_1.1fr] ${stacked ? "lg:grid-cols-1" : ""}`}>
            <div className={`rounded-2xl p-2 transition-transform duration-300 group-hover:-rotate-2 group-hover:scale-[1.03] ${stacked ? "lg:mx-auto lg:w-4/5" : ""}`} style={{ background: soft }}>
              {illustration}
            </div>
            <div>
              <h3 className="display text-2xl font-extrabold uppercase leading-none tracking-tight md:text-3xl">{title}</h3>
              <dl className="mt-3 space-y-1.5 text-sm">
                {rows.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3 border-b border-dashed border-ink/20 pb-1">
                    <dt className="text-ink-soft">{k}</dt>
                    <dd className="tabular text-right font-bold">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
          <span className="hand mt-4 inline-flex items-center gap-1 self-end text-xl text-ink transition-transform group-hover:translate-x-1">
            open chapter <ArrowRight size={18} />
          </span>
        </motion.article>
      </Link>
    </Reveal>
  );
}
