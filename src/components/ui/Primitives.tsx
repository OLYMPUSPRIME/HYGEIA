"use client";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import type { SourceRef } from "@/types/health";
import { cn } from "@/lib/utils/misc";

export function Card({
  children,
  className,
  tape,
  alt,
  as: As = "div",
}: {
  children: ReactNode;
  className?: string;
  tape?: string;
  alt?: boolean;
  as?: "div" | "section" | "article";
}) {
  return (
    <As className={cn("sketch p-5 md:p-6", alt && "sketch-alt", tape && "tape", className)} style={tape ? ({ ["--tape" as string]: tape } as React.CSSProperties) : undefined}>
      {children}
    </As>
  );
}

export function SectionTitle({ children, kicker, color = "var(--color-sun)", action }: { children: ReactNode; kicker?: string; color?: string; action?: ReactNode }) {
  return (
    <div className="mb-5 mt-12 flex flex-wrap items-end justify-between gap-3">
      <div>
        {kicker && <p className="hand text-xl text-ink-soft">{kicker}</p>}
        <h2 className="display text-3xl font-extrabold uppercase tracking-tight md:text-4xl">
          <span className="marker" style={{ ["--mk" as string]: color }}>
            {children}
          </span>
        </h2>
      </div>
      {action}
    </div>
  );
}

export function Stat({
  label,
  value,
  unit,
  hint,
  color = "var(--color-sun-soft)",
  rotate = 0,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  hint?: ReactNode;
  color?: string;
  rotate?: number;
}) {
  return (
    <div className="sketch-soft p-4" style={{ background: color, transform: `rotate(${rotate}deg)` }}>
      <p className="text-xs font-bold uppercase tracking-wider text-ink-soft">{label}</p>
      <p className="display tabular mt-1 text-3xl font-extrabold leading-none md:text-4xl">
        {value}
        {unit && <span className="ml-1 text-base font-bold text-ink-soft">{unit}</span>}
      </p>
      {hint && <p className="mt-1.5 text-sm text-ink-soft">{hint}</p>}
    </div>
  );
}

export function SourceTag({ source, className }: { source: SourceRef | string; className?: string }) {
  const label = typeof source === "string" ? source : source.label;
  const kind = typeof source === "string" ? "seed" : source.kind;
  const icon = kind === "seed" ? "📓" : kind === "manual" ? "✍️" : kind === "ocr" ? "🔍" : "📥";
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border border-dashed border-ink-mute px-2 py-0.5 text-[11px] font-semibold text-ink-soft", className)} title={`Source: ${label}`}>
      <span aria-hidden>{icon}</span> {label}
    </span>
  );
}

export function EmptyState({ title, body, illustration, action }: { title: string; body: ReactNode; illustration?: ReactNode; action?: ReactNode }) {
  return (
    <div className="sketch-flat flex flex-col items-center gap-3 px-6 py-10 text-center">
      {illustration && <div className="w-40 opacity-90">{illustration}</div>}
      <p className="display text-2xl font-extrabold">{title}</p>
      <div className="max-w-md text-ink-soft">{body}</div>
      {action}
    </div>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  color,
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  color?: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          type="button"
          aria-selected={o.value === value}
          className="chip"
          style={color ? ({ ["--ch" as string]: color, ["--chc" as string]: "var(--color-ink)" } as React.CSSProperties) : undefined}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  color = "var(--color-paper)",
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  color?: string;
  wide?: boolean;
}) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    setTimeout(() => ref.current?.focus(), 30);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      prev?.focus();
    };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-ink/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => e.target === e.currentTarget && onClose()}
        >
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby={id}
            tabIndex={-1}
            initial={{ y: 60, rotate: -1.5, opacity: 0 }}
            animate={{ y: 0, rotate: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 24 }}
            className={cn(
              "sketch relative max-h-[92dvh] w-full overflow-y-auto rounded-b-none p-5 outline-none sm:rounded-b-[inherit] md:p-7",
              wide ? "sm:max-w-4xl" : "sm:max-w-xl",
            )}
            style={{ background: color }}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <h2 id={id} className="display text-2xl font-extrabold leading-tight md:text-3xl">
                {title}
              </h2>
              <button type="button" onClick={onClose} className="btn btn-sm shrink-0" aria-label="Close">
                <X size={18} />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.5, delay, ease: [0.2, 0.7, 0.2, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function ProgressBar({ value, max, color = "var(--color-forest)", label, unit = "" }: { value: number; max: number | null; color?: string; label: string; unit?: string }) {
  const pct = max ? Math.min(100, (value / max) * 100) : 0;
  const over = max !== null && value > max;
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
        <span className="font-bold">{label}</span>
        <span className="tabular text-ink-soft">
          <b className="text-ink">{Math.round(value)}</b>
          {max !== null ? ` / ${max}` : ""} {unit}
          {over && <span className="ml-1 font-bold text-coral-deep">▲ over</span>}
        </span>
      </div>
      <div
        className="relative h-5 overflow-hidden rounded-full border-2 border-ink bg-paper-2"
        role="progressbar"
        aria-label={label}
        aria-valuenow={Math.round(value)}
        aria-valuemin={0}
        aria-valuemax={max ?? undefined}
      >
        <motion.div
          className="h-full rounded-full"
          style={{ background: over ? "var(--color-coral)" : color, backgroundImage: "repeating-linear-gradient(-45deg, rgb(255 255 255 / .22) 0 6px, transparent 6px 12px)" }}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ type: "spring", stiffness: 70, damping: 16 }}
        />
      </div>
    </div>
  );
}

export function VerificationBadge({ v }: { v: string }) {
  const map: Record<string, [string, string]> = {
    confirmed: ["Written record", "var(--color-mint)"],
    reliable: ["Reliable", "var(--color-mint)"],
    user_entered: ["You entered", "var(--color-sky-soft)"],
    imported: ["Imported", "var(--color-sky-soft)"],
    historical_unverified: ["Unverified", "var(--color-sun-soft)"],
    user_reported: ["User-reported", "var(--color-lavender-soft)"],
    unverified: ["Unverified", "var(--color-sun-soft)"],
    superseded: ["Superseded", "var(--color-paper-3)"],
    invalidated: ["Invalidated by you", "var(--color-coral-soft)"],
    unknown: ["Details unavailable", "var(--color-sun-soft)"],
  };
  const [label, bg] = map[v] ?? [v, "var(--color-paper-2)"];
  return (
    <span className="inline-flex items-center rounded-full border-2 border-ink px-2 py-0.5 text-[11px] font-bold" style={{ background: bg }}>
      {label}
    </span>
  );
}
