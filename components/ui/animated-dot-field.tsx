"use client";

const COLS = 13;
const ROWS = 5;

const DOTS = Array.from({ length: COLS * ROWS }, (_, i) => {
  const col = i % COLS;
  const row = Math.floor(i / COLS);
  const dx = (col - (COLS - 1) / 2) / ((COLS - 1) / 2);
  const dy = (row - (ROWS - 1) / 2) / ((ROWS - 1) / 2);
  const dist = Math.sqrt(dx * dx + dy * dy);
  const opacity = Math.max(0.08, Math.min(0.65, 0.72 - dist * 0.58));
  const delay = ((col * 0.16 + row * 0.24) % 2.4).toFixed(2);
  const duration = (2.4 + ((col + row) % 3) * 0.45).toFixed(2);
  return {
    id: i,
    leftPct: ((col + 0.5) / COLS) * 100,
    topPct: ((row + 0.5) / ROWS) * 100,
    opacity,
    delay,
    duration,
  };
});

/**
 * Animated vertical-wave white/neutral dot matrix behind the hero CTA.
 * Each dot gently oscillates up and down in a staggered wave.
 */
export function AnimatedDotField() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 -inset-y-6 mx-auto max-w-lg overflow-hidden"
    >
      {DOTS.map((dot) => (
        <span
          key={dot.id}
          style={{
            left: `${dot.leftPct}%`,
            top: `${dot.topPct}%`,
            opacity: dot.opacity,
            animationDelay: `${dot.delay}s`,
            animationDuration: `${dot.duration}s`,
          }}
          className="avt-dot-bob absolute h-[2.5px] w-[2.5px] rounded-full bg-[var(--ink)]"
        />
      ))}
    </div>
  );
}
