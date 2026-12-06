import type { Metadata } from "next";
import { HistoryView } from "@/features/history/HistoryView";

export const metadata: Metadata = { title: "Health History" };

export default function HistoryPage() {
  return <HistoryView />;
}
