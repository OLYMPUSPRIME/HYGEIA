export function DoodleLoader({ label = "Sketching your journal…" }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-24" role="status" aria-live="polite">
      <svg width="120" height="80" viewBox="0 0 120 80" aria-hidden>
        <path
          d="M8 50c10-30 22-30 30 0s20 30 30 0 20-30 30 0 10 18 14 8"
          fill="none"
          stroke="var(--color-coral)"
          strokeWidth="5"
          strokeLinecap="round"
          className="dash-march"
        />
        <g transform="translate(92 14) rotate(35)">
          <rect x="0" y="0" width="10" height="34" rx="2" fill="var(--color-sun)" stroke="var(--color-ink)" strokeWidth="2.5" />
          <path d="M0 34l5 9 5-9" fill="#fffdf7" stroke="var(--color-ink)" strokeWidth="2.5" strokeLinejoin="round" />
        </g>
      </svg>
      <p className="hand text-2xl">{label}</p>
    </div>
  );
}
