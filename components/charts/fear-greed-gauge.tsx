"use client";

import { curve } from "@/components/charts/elastic-curve";
import { MagicCard } from "@/components/ui/magic-card";
import type { FearAndGreedSnapshot } from "@/src/shared/types";

function moodColor(value: number): string {
  if (value <= 24) return "#e11d48"; // Extreme Fear
  if (value <= 44) return "#f59e0b"; // Fear
  if (value <= 55) return "#71717a"; // Neutral
  if (value <= 74) return "#10b981"; // Greed
  return "#059669"; // Extreme Greed
}

function moodPlainEnglish(value: number): string {
  if (value <= 24) {
    return "Most traders feel very nervous right now. Heavy fear often brings choppy swings, and patient buyers watch closely for signs of calm.";
  }
  if (value <= 44) {
    return "People are cautious and hesitant to chase rallies. Prices can stay sensitive to sudden news.";
  }
  if (value <= 55) {
    return "Market mood is balanced. Neither panic selling nor FOMO buying is dominating right now.";
  }
  if (value <= 74) {
    return "Optimism is rising and traders are willing to take more risk. Keep an eye on pullbacks after fast runs.";
  }
  return "Excitement is running very hot. When everyone feels greedy at once, sudden dips become more common.";
}

export function FearGreedGauge({
  data,
  compact = false,
}: {
  data: FearAndGreedSnapshot;
  compact?: boolean;
}) {
  const val = Math.max(0, Math.min(100, Math.round(data.value)));
  const color = moodColor(val);
  const angleDeg = -90 + (val / 100) * 180;

  // 14-day Catmull-Rom sparkline
  const histVals = data.history.map((h) => h.value);
  const spark =
    histVals.length >= 2
      ? curve(histVals, 100, 28, 3, { lo: 0, hi: 100 })
      : null;

  const firstVal = histVals[0];
  const delta =
    firstVal !== undefined ? Math.round(val - firstVal) : null;

  return (
    <MagicCard className="rounded-[24px]">
      <div className={compact ? "p-5" : "p-6"}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          {/* Left: Semicircle Dial + Score */}
          <div className="flex items-center gap-4">
            <div className="relative w-[104px] h-[60px] shrink-0">
              <svg
                viewBox="0 0 120 68"
                className="w-full h-full overflow-visible"
                aria-hidden="true"
              >
                {/* Segmented track */}
                <path
                  d="M 12 60 A 48 48 0 0 1 108 60"
                  fill="none"
                  stroke="var(--border)"
                  strokeWidth="9"
                  strokeLinecap="round"
                />
                {/* Active arc */}
                <path
                  d="M 12 60 A 48 48 0 0 1 108 60"
                  fill="none"
                  stroke={color}
                  strokeWidth="9"
                  strokeLinecap="round"
                  pathLength={100}
                  strokeDasharray={`${val} 100`}
                />
                {/* Needle */}
                <g transform={`translate(60 60) rotate(${angleDeg})`}>
                  <line
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="-36"
                    stroke="var(--ink)"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  <circle cx="0" cy="0" r="4" fill="var(--ink)" />
                </g>
              </svg>
            </div>

            <div className="space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[12px] font-semibold text-[var(--muted)]">
                  Crypto Mood (Fear &amp; Greed)
                </span>
                <span className="font-mono-num text-[10.5px] rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-2 py-0.5 text-[var(--muted)]">
                  CMC Index
                </span>
              </div>
              <div className="flex items-baseline gap-2.5">
                <span className="font-display text-[30px] font-bold tracking-[-0.03em] text-[var(--ink)] font-mono-num leading-none">
                  {val}
                </span>
                <span className="text-[13px] font-mono-num text-[var(--muted)]">
                  / 100
                </span>
                <span
                  className="rounded-full px-2.5 py-0.5 text-[12px] font-semibold"
                  style={{
                    color,
                    backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)`,
                  }}
                >
                  {data.classification}
                </span>
              </div>
            </div>
          </div>

          {/* Middle: Plain-English Meaning */}
          <p className="text-[13.5px] leading-relaxed text-[var(--muted-dark)] m-0 md:max-w-md flex-1">
            {moodPlainEnglish(val)}
          </p>

          {/* Right: 14-day Trend Sparkline */}
          {spark && (
            <div className="flex flex-col items-start md:items-end gap-1 shrink-0 min-w-[132px]">
              <div className="flex items-center gap-2 text-[11.5px] font-mono-num text-[var(--muted)]">
                <span>Last {histVals.length}d trend</span>
                {delta !== null && (
                  <span
                    className="font-semibold"
                    style={{
                      color:
                        delta > 0
                          ? "var(--pos)"
                          : delta < 0
                            ? "var(--neg)"
                            : "var(--muted-dark)",
                    }}
                  >
                    {delta > 0 ? `+${delta}` : delta}
                  </span>
                )}
              </div>
              <svg
                viewBox="0 0 100 28"
                preserveAspectRatio="none"
                className="w-[132px] h-[30px] overflow-visible"
                aria-hidden="true"
              >
                <path
                  d={spark.d}
                  fill="none"
                  stroke={color}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            </div>
          )}
        </div>
      </div>
    </MagicCard>
  );
}
