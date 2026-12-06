"use client";
import { useHealth } from "@/lib/store/HealthProvider";
import { Heart } from "@/components/doodles/Decor";

export function Footer() {
  const { all, mode } = useHealth();
  return (
    <footer className="mx-auto mb-24 max-w-7xl px-4 md:px-6 lg:mb-8">
      <div className="sketch-flat flex flex-col gap-3 px-5 py-5 text-sm text-ink-soft md:flex-row md:items-center md:justify-between">
        <p className="flex items-center gap-2">
          <Heart size={20} />
          <span>
            <b className="display text-ink">HYGEIA</b> · A healthier you. A brighter tomorrow.
          </span>
        </p>
        <p className="text-xs">
          History read from{" "}
          {all.files.map((f, i) => (
            <span key={f.name}>
              <code className={f.found ? "" : "line-through"}>data/{f.name}</code>
              {i < all.files.length - 1 ? ", " : ""}
            </span>
          ))}{" "}
          · {mode === "local" ? "new entries saved in this browser" : "new entries synced to Supabase"} · Not medical advice.
        </p>
      </div>
    </footer>
  );
}
