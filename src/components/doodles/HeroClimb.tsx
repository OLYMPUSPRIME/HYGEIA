"use client";

import { animate, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";

/** Trail from the valley (start weight) to the summit flag (goal weight). */
const TRAIL: [number, number][] = [
  [60, 372], [120, 360], [170, 336], [150, 306], [200, 286], [262, 276],
  [240, 246], [292, 222], [350, 214], [330, 186], [380, 160], [420, 140], [446, 112], [462, 92],
];

function pointAt(t: number): { x: number; y: number; angle: number } {
  const segs = TRAIL.slice(1).map((p, i) => {
    const a = TRAIL[i];
    return { a, b: p, len: Math.hypot(p[0] - a[0], p[1] - a[1]) };
  });
  const total = segs.reduce((s, x) => s + x.len, 0);
  let d = Math.max(0, Math.min(1, t)) * total;
  for (const s of segs) {
    if (d <= s.len) {
      const k = d / s.len;
      return { x: s.a[0] + (s.b[0] - s.a[0]) * k, y: s.a[1] + (s.b[1] - s.a[1]) * k, angle: Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0]) };
    }
    d -= s.len;
  }
  const last = TRAIL[TRAIL.length - 1];
  return { x: last[0], y: last[1], angle: 0 };
}

const trailPath = `M${TRAIL.map((p) => p.join(" ")).join(" L")}`;

export function HeroClimb({
  progress,
  startLabel,
  goalLabel,
  currentLabel,
}: {
  /** 0–100, or null when unknown */
  progress: number | null;
  startLabel: string;
  goalLabel: string;
  currentLabel: string;
}) {
  const reduce = useReducedMotion();
  const target = (progress ?? 0) / 100;
  const [t, setT] = useState(reduce ? target : 0);

  useEffect(() => {
    if (reduce) {
      setT(target);
      return;
    }
    const c = animate(0, target, { duration: 2.4, ease: [0.3, 0.7, 0.2, 1], delay: 0.4, onUpdate: setT });
    return () => c.stop();
  }, [target, reduce]);

  const p = useMemo(() => pointAt(t), [t]);
  const bob = Math.sin(t * 60) * 1.5;

  return (
    <svg
      viewBox="0 0 560 420"
      className="w-full h-auto"
      role="img"
      aria-label={`Illustration: a climber on a mountain trail, ${progress ?? 0}% of the way from ${startLabel} to the ${goalLabel} goal`}
    >
      <g fill="none" stroke="var(--color-ink)" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
        {/* sun */}
        <g transform="translate(96 92)" className="origin-center">
          <circle r="34" fill="var(--color-sun)" />
          {Array.from({ length: 12 }).map((_, i) => {
            const a = (i / 12) * Math.PI * 2;
            return <line key={i} x1={Math.cos(a) * 44} y1={Math.sin(a) * 44} x2={Math.cos(a) * (i % 2 ? 54 : 60)} y2={Math.sin(a) * (i % 2 ? 54 : 60)} />;
          })}
          <path d="M-12 -4c2-3 6-3 8 0M6 -4c2-3 6-3 8 0M-10 8c6 6 14 6 20 0" strokeWidth={2.5} />
        </g>
        {/* clouds */}
        <path d="M300 64c-10 0-12-13-3-16 0-11 14-15 21-8 3-12 22-14 27-2 9-5 21 0 20 10 10 0 13 16 1 16z" fill="#fffdf7" />
        <path d="M470 196c-7 0-9-9-2-11 0-8 10-10 15-5 2-8 15-9 19-1 6-3 15 0 14 7 7 0 9 10 1 10z" fill="#fffdf7" strokeWidth={2.5} />
        {/* birds */}
        <path d="M210 120c4-4 8-4 10 0 2-4 6-4 10 0M240 96c3-3 6-3 8 0 2-3 5-3 8 0" strokeWidth={2.2} />

        {/* back mountain */}
        <path d="M250 388L392 150l46 44 52-60 66 254z" fill="var(--color-sage-soft)" strokeWidth={2.5} />
        {/* main mountain */}
        <path d="M12 392C90 330 160 300 230 230S380 120 462 76c30 60 60 150 92 316z" fill="var(--color-sage)" />
        {/* snow cap */}
        <path d="M418 110c14-12 30-24 44-34 10 18 18 36 26 56-10-6-18-2-24 6-6-10-14-8-20 0-6-10-16-14-26-28z" fill="#fffdf7" />
        {/* trees */}
        {[[60, 350], [96, 342], [520, 360]].map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            <path d="M0 -36L14 -6H-14z" fill="var(--color-forest-2)" />
            <path d="M0 -6v12" />
          </g>
        ))}
        {/* trail: full dashed + completed solid */}
        <path d={trailPath} stroke="#fffdf7" strokeWidth={9} />
        <path d={trailPath} strokeWidth={2.4} strokeDasharray="7 9" stroke="var(--color-ink-soft)" />
        <path
          d={trailPath}
          stroke="var(--color-coral)"
          strokeWidth={5}
          pathLength={1}
          strokeDasharray={`${t} 1`}
        />
        {/* summit flag */}
        <path d="M462 92V38" />
        <path d="M462 40c14-6 26 6 40 0v26c-14 6-26-6-40 0z" fill="var(--color-coral)" />
        {/* start marker */}
        <circle cx={TRAIL[0][0]} cy={TRAIL[0][1]} r="7" fill="var(--color-paper)" />

        {/* climber */}
        <g transform={`translate(${p.x} ${p.y - 26 + bob})`}>
          <circle cx="0" cy="-16" r="8" fill="#fffdf7" />
          <path d="M0 -8v16M0 8l-8 12M0 8l9 11M0 -2l-9 6M0 -2l10 -8" />
          <rect x="-12" y="-6" width="9" height="13" rx="3" fill="var(--color-sun)" strokeWidth={2.2} />
          <path d="M10 -10l4 -12" strokeWidth={2.2} />
        </g>
      </g>

      {/* labels */}
      <g className="hand" fill="var(--color-ink)">
        <text x="16" y="408" fontSize="22">start · {startLabel}</text>
        <text x="420" y="28" fontSize="22">goal · {goalLabel}</text>
        {/* label sits right of the climber low on the trail, left of it near the summit (keeps clear of the flag) */}
        <g transform={p.x > 300 ? `translate(${p.x - 190} ${p.y + 6}) rotate(-4)` : `translate(${p.x + 22} ${Math.max(p.y - 64, 70)}) rotate(-4)`}>
          <text fontSize="24" fontWeight={700}>{currentLabel}</text>
          {progress !== null && (
            <text y="24" fontSize="20" fill="var(--color-forest)">
              {Math.round(progress)}% of the way!
            </text>
          )}
        </g>
      </g>
    </svg>
  );
}
