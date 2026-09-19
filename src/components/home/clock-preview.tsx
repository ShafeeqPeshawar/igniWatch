const HOUR_TICK_ANGLES = Array.from({ length: 12 }, (_, i) => i * 30);

// A static, decorative watch face — not a functional clock. Hands are fixed
// at a classic "10:09:30" display position. aria-hidden because it conveys
// no real information; see Hero for the accompanying text.
export function ClockPreview() {
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto h-64 w-64 rounded-full border border-border bg-surface shadow-lg sm:h-80 sm:w-80"
    >
      <svg viewBox="0 0 200 200" className="h-full w-full">
        {HOUR_TICK_ANGLES.map((angle) => (
          <line
            key={angle}
            x1="100"
            y1="16"
            x2="100"
            y2="30"
            strokeWidth="3"
            strokeLinecap="round"
            className="stroke-foreground-muted"
            transform={`rotate(${angle} 100 100)`}
          />
        ))}

        <line
          x1="100"
          y1="100"
          x2="100"
          y2="58"
          strokeWidth="5"
          strokeLinecap="round"
          className="stroke-foreground"
          transform="rotate(304.5 100 100)"
        />
        <line
          x1="100"
          y1="100"
          x2="100"
          y2="36"
          strokeWidth="4"
          strokeLinecap="round"
          className="stroke-foreground"
          transform="rotate(57 100 100)"
        />
        <line
          x1="100"
          y1="114"
          x2="100"
          y2="30"
          strokeWidth="2"
          strokeLinecap="round"
          className="stroke-accent"
          transform="rotate(180 100 100)"
        />

        <circle cx="100" cy="100" r="4" className="fill-foreground" />
      </svg>
    </div>
  );
}
