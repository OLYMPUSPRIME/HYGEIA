import type { Metadata } from "next";
import { MedicationsView } from "@/features/medications/MedicationsView";

export const metadata: Metadata = { title: "My Medication Journey" };

export default function MedicationsPage() {
  return <MedicationsView />;
}
