import type { Metadata } from "next";
import { Suspense } from "react";
import { ImportCenter } from "@/features/import/ImportCenter";
import { DoodleLoader } from "@/components/ui/DoodleLoader";

export const metadata: Metadata = { title: "Add New Health Data" };

export default function ImportPage() {
  return (
    <Suspense fallback={<DoodleLoader />}>
      <ImportCenter />
    </Suspense>
  );
}
