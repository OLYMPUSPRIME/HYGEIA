"use client";
import { useSearchParams } from "next/navigation";
import { Download } from "lucide-react";
import { useHealth } from "@/lib/store/HealthProvider";
import type { ImportCategory } from "@/types/health";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, SectionTitle } from "@/components/ui/Primitives";
import { CurvyArrow, Plus, Sparkle } from "@/components/doodles/Decor";
import { ImportWorkflow } from "./ImportWorkflow";

const CAT_LABEL: Record<ImportCategory, string> = { body: "📏 Body", diet: "🥗 Diet", prescription: "💊 Prescription", fitness: "🏋️ Fitness" };
const STATUS_BG: Record<string, string> = { completed: "var(--color-mint)", partial: "var(--color-sun-soft)", cancelled: "var(--color-paper-3)", failed: "var(--color-coral-soft)" };

export function ImportCenter() {
  const params = useSearchParams();
  const raw = params.get("category");
  const lock = raw && ["body", "diet", "prescription", "fitness"].includes(raw) ? (raw as ImportCategory) : undefined;
  const { all, user, mode } = useHealth();

  function exportBackup() {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), app: "HYGEIA", mode, data: user }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `hygeia-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <PageHeader
        eyebrow="＋ Import centre"
        title="Add New Health Data"
        subtitle="Upload it, check it, confirm it. Nothing is saved — or overwritten — without your say-so."
        color="var(--color-sun)"
        annotation="body · diet · prescriptions · fitness"
        illustration={
          <div className="relative grid aspect-square place-items-center">
            <div className="sketch grid h-3/4 w-3/4 rotate-3 place-items-center bg-sun-soft">
              <Plus size={120} />
            </div>
            <CurvyArrow size={90} className="absolute -left-2 bottom-6 -rotate-12" />
            <Sparkle size={40} className="absolute right-4 top-4 animate-float" />
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card tape="var(--color-sun)">
          <ImportWorkflow lockCategory={lock} key={lock ?? "all"} />
        </Card>
        <div className="space-y-5">
          <Card alt>
            <p className="hand text-2xl">what can I upload?</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li><b>Body</b> — MD (like data/Body.md or weight.md), CSV or JSON with a date column plus weight / waist / hip… columns.</li>
              <li><b>Diet plan</b> — MD with “Breakfast options” style sections and “— 400 kcal; 20 g protein…” lines, or JSON with <code>mealSlots</code>. Always saved as a new version.</li>
              <li><b>Prescription</b> — PDF, PNG or JPG. Text is read on your device (OCR), you review every field, and the original file is kept.</li>
              <li><b>Fitness</b> — CSV or JSON with date, type, duration, intensity, distance, calories, notes.</li>
            </ul>
          </Card>
          <Card>
            <p className="font-bold">Your data</p>
            <p className="mt-1 text-sm text-ink-soft">
              {mode === "local"
                ? "Local mode: entries live in this browser’s IndexedDB. Download a backup now and then."
                : "Synced to Supabase. A JSON backup is still handy."}
            </p>
            <button type="button" className="btn btn-sm mt-3" onClick={exportBackup}><Download size={16} /> Download JSON backup</button>
          </Card>
        </div>
      </div>

      <SectionTitle kicker="every upload, logged" color="var(--color-sun-soft)">Import history</SectionTitle>
      {all.imports.length === 0 ? (
        <p className="sketch-flat p-6 text-center text-ink-soft">No imports yet. Your first upload will appear here.</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border-[2.5px] border-ink bg-[#fffdf7] shadow-[4px_4px_0_var(--color-ink)]">
          <table className="w-full min-w-[680px] text-sm">
            <caption className="sr-only">Import history</caption>
            <thead className="bg-sun-soft text-left text-xs uppercase">
              <tr>
                <th scope="col" className="p-3">File</th>
                <th scope="col" className="p-3">Imported</th>
                <th scope="col" className="p-3">Category</th>
                <th scope="col" className="p-3">Added</th>
                <th scope="col" className="p-3">Replaced</th>
                <th scope="col" className="p-3">Duplicates skipped</th>
                <th scope="col" className="p-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {all.imports.map((i) => (
                <tr key={i.id} className="border-t-2 border-dashed border-ink/20">
                  <th scope="row" className="max-w-[220px] truncate p-3 text-left font-semibold">{i.filename}</th>
                  <td className="tabular p-3">{new Date(i.importedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</td>
                  <td className="p-3">{CAT_LABEL[i.category]}</td>
                  <td className="tabular p-3">{i.added}</td>
                  <td className="tabular p-3">{i.replaced}</td>
                  <td className="tabular p-3">{i.duplicatesSkipped}</td>
                  <td className="p-3">
                    <span className="inline-block rounded-full border-2 border-ink px-2 py-0.5 text-[11px] font-bold" style={{ background: STATUS_BG[i.status] }}>{i.status}</span>
                    {i.message && <span className="block text-[11px] text-ink-mute">{i.message}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
