import type { Metadata } from "next";
import { BodyView } from "@/features/body/BodyView";

export const metadata: Metadata = { title: "My Body Journey" };

export default function BodyPage() {
  return <BodyView />;
}
