/* Small hand-drawn decorations. All strokes use currentColor so they inherit ink. */
import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number; fill?: string };

const base = (size: number | undefined, props: P) => ({
  width: size ?? props.width ?? 32,
  height: size ?? props.height ?? 32,
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
});

export function Star({ size, fill = "var(--color-sun)", ...p }: P) {
  return (
    <svg viewBox="0 0 40 40" {...base(size, p)} {...p}>
      <path
        d="M20 3.5c1.6 4.6 3 8.3 4.6 11.4 4 .3 8 .5 12 1.2-3 2.8-6 5.3-9 7.6 1 4.2 2 8.2 2.6 12.4-3.7-2.4-7-4.4-10.4-6.4-3.4 2-6.8 4.3-10.3 6.6.8-4.3 1.8-8.4 3-12.5-3.1-2.3-6.1-4.9-9-7.7 4-.7 8-1 12-1.3 1.6-3.3 3-7 4.5-11.3z"
        fill={fill}
      />
    </svg>
  );
}

export function Sparkle({ size, fill = "var(--color-sun)", ...p }: P) {
  return (
    <svg viewBox="0 0 40 40" {...base(size, p)} {...p}>
      <path d="M20 4c1 8.5 4 11.6 15.5 16-11 4.2-14.3 7.4-15.5 16-1.3-8.6-4.5-11.8-15.5-16C16 15.6 19 12.5 20 4z" fill={fill} />
    </svg>
  );
}

export function Squiggle({ size, ...p }: P) {
  return (
    <svg viewBox="0 0 120 24" width={size ?? 120} height={(size ?? 120) / 5} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" aria-hidden {...p}>
      <path d="M3 14c8-10 14-10 20 0s13 10 20 0 13-10 20 0 13 10 20 0 13-10 20 0 9 6 14 2" />
    </svg>
  );
}

export function CurvyArrow({ size, flip, style, ...p }: P & { flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 90 70"
      {...base(size, p)}
      width={size ?? 90}
      height={((size ?? 90) * 70) / 90}
      {...p}
      style={{ transform: flip ? "scaleX(-1)" : undefined, ...(style ?? {}) }}
    >
      <path d="M6 12c18-8 40-4 50 12 8 13 6 26 0 36" />
      <path d="M45 52c4 3 7 6 11 9 2-5 4-9 7-13" />
    </svg>
  );
}

export function Heart({ size, fill = "var(--color-coral)", ...p }: P) {
  return (
    <svg viewBox="0 0 40 40" {...base(size, p)} {...p}>
      <path d="M20 34C9 26 3.5 20 4.3 12.6 5 6.8 11.5 4 16 7.4c1.6 1.2 3 2.8 4 4.4 1-1.8 2.3-3.3 4-4.5 4.8-3.4 11-.4 11.7 5.4C36.5 20.3 31 26 20 34z" fill={fill} />
    </svg>
  );
}

export function Leaf({ size, fill = "var(--color-mint)", ...p }: P) {
  return (
    <svg viewBox="0 0 40 40" {...base(size, p)} {...p}>
      <path d="M6 34C5 18 14 6 34 5c1 18-9 29-28 29z" fill={fill} />
      <path d="M8 32C15 24 21 17 28 11" />
    </svg>
  );
}

export function ScribbleCircle({ size, ...p }: P) {
  return (
    <svg viewBox="0 0 120 60" width={size ?? 120} height={(size ?? 120) / 2} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden {...p}>
      <path d="M62 6C30 4 6 14 5 30s28 25 58 24 52-10 51-26C113 12 86 4 56 7c-14 1-27 4-36 9" />
    </svg>
  );
}

export function Sun({ size, ...p }: P) {
  return (
    <svg viewBox="0 0 80 80" {...base(size, p)} {...p}>
      <circle cx="40" cy="40" r="16" fill="var(--color-sun)" />
      {Array.from({ length: 10 }).map((_, i) => {
        const a = (i / 10) * Math.PI * 2;
        const r1 = 23;
        const r2 = i % 2 ? 31 : 35;
        return <line key={i} x1={40 + Math.cos(a) * r1} y1={40 + Math.sin(a) * r1} x2={40 + Math.cos(a) * r2} y2={40 + Math.sin(a) * r2} />;
      })}
    </svg>
  );
}

export function Cloud({ size, ...p }: P) {
  return (
    <svg viewBox="0 0 100 50" width={size ?? 100} height={(size ?? 100) / 2} fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" aria-hidden {...p}>
      <path d="M14 42c-9 0-11-12-3-15 0-10 13-14 19-7 3-11 20-13 25-2 8-5 19 0 18 9 9 0 12 15 1 15H14z" fill="#fffdf7" />
    </svg>
  );
}

export function Underline({ color = "var(--color-coral)", className }: { color?: string; className?: string }) {
  return (
    <svg viewBox="0 0 300 20" preserveAspectRatio="none" className={className} aria-hidden fill="none">
      <path d="M4 13c60-7 120-9 180-6s80 4 112 1" stroke={color} strokeWidth={6} strokeLinecap="round" />
    </svg>
  );
}

export function Plus({ size, ...p }: P) {
  return (
    <svg viewBox="0 0 30 30" {...base(size, p)} {...p}>
      <path d="M15 4c.3 7 .2 14-.3 22M4 15.5c7-.4 15-.5 22 .2" />
    </svg>
  );
}

export function Moon({ size, fill = "var(--color-lavender)", ...p }: P) {
  return (
    <svg viewBox="0 0 40 40" {...base(size, p)} {...p}>
      <path d="M26 5C16 6 9 14 10 23s10 15 20 12c-8-2-13-9-12-17 1-6 4-10 8-13z" fill={fill} />
    </svg>
  );
}
