import type { Metadata } from "next";
import { PlanDetail } from "@/features/diet/PlanDetail";
import { loadSeed } from "@/lib/seed/loadSeed";

export const metadata: Metadata = { title: "Diet plan" };

/** Pre-render plans from data/food.md; user-imported plans render on demand. */
export async function generateStaticParams() {
  const seed = await loadSeed();
  return seed.dietPlans.map((p) => ({ planId: p.id }));
}

export default async function PlanPage({ params }: { params: Promise<{ planId: string }> }) {
  const { planId } = await params;
  return <PlanDetail planId={decodeURIComponent(planId)} />;
}
