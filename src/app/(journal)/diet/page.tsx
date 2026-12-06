import type { Metadata } from "next";
import { DietIndex } from "@/features/diet/DietIndex";

export const metadata: Metadata = { title: "My Food Journey" };

export default function DietPage() {
  return <DietIndex />;
}
