/* Larger category illustrations. Hand-drawn feel: uneven paths, ink outlines, flat fills. */
import type { SVGProps } from "react";

const ink = {
  fill: "none",
  stroke: "var(--color-ink)",
  strokeWidth: 3,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

type P = SVGProps<SVGSVGElement>;

/* ─── Diet: food journal with a plate, veg and fruit ──────────────── */
export function FoodJournal(props: P) {
  return (
    <svg viewBox="0 0 260 200" role="img" aria-label="Illustrated food journal with a plate of vegetables" {...props}>
      <g {...ink}>
        {/* journal */}
        <path d="M30 40c40-6 80-6 100 2 22-8 62-8 102-2l-4 140c-38-6-72-4-98 4-26-8-60-10-96-4z" fill="#fffdf7" />
        <path d="M130 42c-1 46 0 94 0 142" />
        {[62, 80, 98, 116, 134, 152].map((y) => (
          <path key={y} d={`M146 ${y}c22-2 44-2 70 0`} stroke="var(--color-sky)" strokeWidth={2} />
        ))}
        <path d="M150 70c8-3 16-3 22 0" />
        <path d="M150 88c14-2 30-2 44 0" />
        <path d="M150 106c10-1 20-1 30 1" />
        {/* plate */}
        <ellipse cx="80" cy="112" rx="40" ry="38" fill="#fff" />
        <ellipse cx="80" cy="112" rx="29" ry="27" fill="var(--color-coral-soft)" />
        {/* broccoli */}
        <path d="M70 118c-2-6-1-12 3-16" />
        <path d="M60 104c-4-8 4-14 10-10 2-7 12-7 13 0 7-2 11 6 6 11-4 4-24 5-29-1z" fill="var(--color-mint)" />
        {/* carrot */}
        <path d="M88 124l20-22c4-3 8 1 5 5l-22 20z" fill="var(--color-coral)" />
        <path d="M110 100c2-5 6-7 9-6M113 104c4-2 8-1 10 1" stroke="var(--color-forest)" />
        {/* egg */}
        <ellipse cx="72" cy="128" rx="11" ry="8" fill="#fff" />
        <circle cx="73" cy="128" r="4" fill="var(--color-sun)" />
        {/* fork */}
        <path d="M22 80v60M16 80v14c0 6 12 6 12 0V80" />
        {/* apple */}
        <path d="M200 160c-14 4-22-8-18-18 3-8 12-8 17-4 5-4 14-4 17 4 4 10-4 22-16 18z" fill="var(--color-coral)" />
        <path d="M199 138c0-6 2-10 6-12" />
        <path d="M205 130c5-4 10-3 12 0-4 3-8 3-12 0z" fill="var(--color-mint)" />
      </g>
      <text x="152" y="182" className="hand" fontSize="17" fill="var(--color-ink)" transform="rotate(-4 152 182)">
        eat well!
      </text>
    </svg>
  );
}

/* ─── Body: outline with measuring tape ───────────────────────────── */
export function BodyTape(props: P) {
  return (
    <svg viewBox="0 0 220 220" role="img" aria-label="Hand-drawn body outline wrapped with a measuring tape" {...props}>
      <g {...ink}>
        <circle cx="110" cy="34" r="18" fill="#fffdf7" />
        <path
          d="M110 54c-14 0-30 4-38 12-8 8-12 30-16 52M110 54c14 0 30 4 38 12 8 8 12 30 16 52M80 74c-2 30 0 54 4 76l-4 56M140 74c2 30 0 54-4 76l4 56M84 150c8 4 18 6 26 6s18-2 26-6M110 156v50"
          fill="none"
        />
        <path d="M74 68c10 28 62 28 72 0" fill="var(--color-sky-soft)" strokeWidth={2} />
        {/* tape around waist */}
        <path d="M70 112c20 12 60 12 80 0l4 14c-24 14-64 14-88 0z" fill="var(--color-sun)" />
        {[78, 88, 98, 108, 118, 128, 138].map((x, i) => (
          <path key={x} d={`M${x} ${118 + (i === 3 ? 1 : 0)}v${i % 2 ? 4 : 7}`} strokeWidth={2} />
        ))}
        {/* tape tail */}
        <path d="M154 120c16 6 26 20 22 36-3 12-14 18-24 16l2-12c6 1 10-3 10-9 1-8-6-15-14-17z" fill="var(--color-sun)" />
        <rect x="146" y="164" width="16" height="12" rx="3" fill="var(--color-coral)" />
      </g>
      <text x="14" y="122" className="hand" fontSize="18" fill="var(--color-ink)" transform="rotate(-8 14 122)">
        cm by cm
      </text>
    </svg>
  );
}

/* ─── Medications: tablet strip ───────────────────────────────────── */
export function PillStrip(props: P & { count?: number }) {
  const { count = 8, ...rest } = props;
  return (
    <svg viewBox="0 0 260 170" role="img" aria-label="Illustrated blister strip of tablets" {...rest}>
      <g {...ink}>
        <path d="M22 30c70-6 150-6 216 0l-4 112c-70 6-140 6-208 0z" fill="#e8edf2" transform="rotate(-4 130 86)" />
        <g transform="rotate(-4 130 86)">
          {Array.from({ length: 8 }).map((_, i) => {
            const col = i % 4;
            const row = Math.floor(i / 4);
            const cx = 60 + col * 48;
            const cy = 64 + row * 46;
            const full = i < count;
            return (
              <g key={i}>
                <ellipse cx={cx} cy={cy} rx="19" ry="15" fill={full ? "#fff" : "#d5dbe2"} />
                {full ? (
                  <g transform={`rotate(${(i * 23) % 40 - 20} ${cx} ${cy})`}>
                    <rect x={cx - 13} y={cy - 6} width="26" height="12" rx="6" fill={i % 3 === 0 ? "var(--color-lavender)" : i % 3 === 1 ? "var(--color-coral)" : "var(--color-mint)"} />
                    <path d={`M${cx} ${cy - 6}v12`} strokeWidth={2} />
                  </g>
                ) : (
                  <path d={`M${cx - 8} ${cy - 4}l5 4-3 5 6 2`} strokeWidth={2} />
                )}
              </g>
            );
          })}
          <path d="M40 40c4-3 8-3 12 0M200 128c5 2 9 2 12-1" strokeWidth={2} />
        </g>
      </g>
      <text x="168" y="164" className="hand" fontSize="17" fill="var(--color-ink)">
        on time ✓
      </text>
    </svg>
  );
}

/* ─── Fitness: dumbbells, kettlebell and motion lines ─────────────── */
export function Dumbbells(props: P) {
  return (
    <svg viewBox="0 0 260 190" role="img" aria-label="Hand-drawn dumbbells, kettlebell and movement doodles" {...props}>
      <g {...ink}>
        <g transform="rotate(-14 110 70)">
          <rect x="60" y="62" width="100" height="14" rx="6" fill="#d9d4c7" />
          <rect x="38" y="42" width="24" height="54" rx="7" fill="var(--color-sun)" />
          <rect x="24" y="50" width="16" height="38" rx="6" fill="var(--color-sun)" />
          <rect x="158" y="42" width="24" height="54" rx="7" fill="var(--color-sun)" />
          <rect x="180" y="50" width="16" height="38" rx="6" fill="var(--color-sun)" />
        </g>
        {/* kettlebell */}
        <path d="M168 118c0-16 30-16 30 0" strokeWidth={6} />
        <path d="M156 160c-8-24 8-40 27-40s35 16 27 40c-10 8-44 8-54 0z" fill="var(--color-coral)" />
        <path d="M172 146c6 2 14 2 22 0" stroke="#fffdf7" />
        {/* sneaker */}
        <path d="M24 150c10-4 18-14 24-12 6 2 10 10 22 12 10 2 22 2 26 10v8H24z" fill="var(--color-sky)" />
        <path d="M24 162h72M44 142l6 8M52 140l6 8" strokeWidth={2} />
        {/* motion lines */}
        <path d="M110 140c12 0 22 0 30 2M114 152c8 0 14 0 20 1M222 70c10-6 18-6 26-2M226 86c8-2 14-2 20 0" />
      </g>
      <text x="96" y="182" className="hand" fontSize="18" fill="var(--color-ink)" transform="rotate(-3 96 182)">
        keep moving
      </text>
    </svg>
  );
}

/* ─── History: medical notebook with notes and stethoscope ────────── */
export function Notebook(props: P) {
  return (
    <svg viewBox="0 0 240 200" role="img" aria-label="Medical notebook with handwritten notes and a stethoscope" {...props}>
      <g {...ink}>
        <path d="M44 18c50-4 100-4 150 0l-4 168c-48 4-96 4-144 0z" fill="#fffdf7" />
        <path d="M44 18c-6 54-6 110 2 168" fill="var(--color-mint)" />
        {[36, 58, 80, 102, 124, 146, 168].map((y) => (
          <g key={y}>
            <circle cx="44" cy={y} r="5" fill="var(--color-paper)" />
          </g>
        ))}
        {[50, 70, 90, 110, 130].map((y, i) => (
          <path key={y} d={`M68 ${y}c${30 + i * 6}-2 ${70 - i * 4}-2 ${96 - i * 8} 0`} strokeWidth={2} stroke="var(--color-ink-soft)" />
        ))}
        <path d="M70 152l8 8 14-18" stroke="var(--color-forest)" strokeWidth={4} />
        {/* stethoscope */}
        <path d="M186 40c-14 20-16 50 0 70 16 18 4 50-20 52" />
        <path d="M208 40c10 20 10 48-4 66" />
        <circle cx="160" cy="166" r="12" fill="var(--color-lavender)" />
        <circle cx="160" cy="166" r="5" fill="#fff" />
        <circle cx="186" cy="38" r="4" fill="var(--color-ink)" />
        <circle cx="208" cy="38" r="4" fill="var(--color-ink)" />
      </g>
      <text x="70" y="40" className="hand" fontSize="15" fill="var(--color-ink)">
        my notes
      </text>
    </svg>
  );
}

/* ─── Meal slot icons ─────────────────────────────────────────────── */
export function MealIcon({ slot, size = 56 }: { slot: string; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 60 60", "aria-hidden": true as const };
  switch (slot) {
    case "early_breakfast":
      return (
        <svg {...common}>
          <g {...ink} strokeWidth={2.6}>
            <path d="M18 18h24l-3 34H21z" fill="var(--color-sky-soft)" />
            <path d="M19 30h22" stroke="var(--color-sky)" />
            <circle cx="46" cy="14" r="4" fill="#c99d6a" />
            <circle cx="52" cy="22" r="3" fill="#c99d6a" />
          </g>
        </svg>
      );
    case "breakfast":
      return (
        <svg {...common}>
          <g {...ink} strokeWidth={2.6}>
            <ellipse cx="30" cy="36" rx="24" ry="14" fill="#fff" />
            <ellipse cx="22" cy="33" rx="8" ry="5" fill="var(--color-paper-2)" />
            <ellipse cx="36" cy="31" rx="8" ry="5" fill="var(--color-paper-2)" />
            <ellipse cx="36" cy="41" rx="7" ry="4" fill="var(--color-sun)" />
            <path d="M28 12c-2 4 2 6 0 10M36 12c-2 4 2 6 0 10" strokeWidth={2} />
          </g>
        </svg>
      );
    case "mid_morning":
      return (
        <svg {...common}>
          <g {...ink} strokeWidth={2.6}>
            <circle cx="26" cy="34" r="15" fill="#ffb347" />
            <path d="M26 19c0-5 3-8 7-9" />
            <path d="M32 12c6-4 11-2 12 2-5 3-9 2-12-2z" fill="var(--color-mint)" />
            <path d="M44 30l8 22h-14z" fill="var(--color-mint-soft)" />
          </g>
        </svg>
      );
    case "lunch":
      return (
        <svg {...common}>
          <g {...ink} strokeWidth={2.6}>
            <path d="M6 28h48c0 14-10 22-24 22S6 42 6 28z" fill="var(--color-coral-soft)" />
            <circle cx="20" cy="25" r="5" fill="var(--color-mint)" />
            <circle cx="31" cy="23" r="5" fill="var(--color-sun)" />
            <circle cx="41" cy="25" r="5" fill="var(--color-coral)" />
          </g>
        </svg>
      );
    case "evening_snack":
      return (
        <svg {...common}>
          <g {...ink} strokeWidth={2.6}>
            <path d="M14 24h26v16c0 8-6 12-13 12s-13-4-13-12z" fill="#fff" />
            <path d="M40 28c8 0 8 12 0 12" />
            <path d="M22 10c-2 4 2 6 0 10M30 10c-2 4 2 6 0 10" strokeWidth={2} />
          </g>
        </svg>
      );
    case "dinner":
      return (
        <svg {...common}>
          <g {...ink} strokeWidth={2.6}>
            <path d="M8 30h44c-2 12-10 20-22 20S10 42 8 30z" fill="var(--color-sun-soft)" />
            <path d="M14 30c6-6 12-6 16-2 5-5 11-5 16 2" fill="var(--color-sun)" />
            <path d="M46 8l-8 20" />
          </g>
        </svg>
      );
    case "bedtime":
      return (
        <svg {...common}>
          <g {...ink} strokeWidth={2.6}>
            <path d="M12 26h26v14c0 7-6 11-13 11s-13-4-13-11z" fill="var(--color-lavender-soft)" />
            <path d="M38 30c7 0 7 10 0 10" />
            <path d="M48 8c-6 1-9 6-8 11s6 8 11 6c-4-1-6-4-6-8 0-4 1-7 3-9z" fill="var(--color-lavender)" />
          </g>
        </svg>
      );
    default:
      return null;
  }
}
