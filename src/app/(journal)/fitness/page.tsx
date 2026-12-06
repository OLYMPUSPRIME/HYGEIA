import type { Metadata } from "next";
import { FitnessView } from "@/features/fitness/FitnessView";

export const metadata: Metadata = { title: "My Fitness Journey" };

export default function FitnessPage() {
  return <FitnessView />;
}
