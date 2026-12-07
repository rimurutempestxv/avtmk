"use client";

import type React from "react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { TokenLogo } from "@/components/ui/token-logo";
import {
  clamp,
  curve,
  formatScrubDate,
  mix,
  stillness,
  trace,
  type Pt,
} from "@/components/charts/elastic-curve";
import type { ComparisonReport } from "@/src/shared/types";

const LIGHT_COLORS = ["#0f8a5f", "#1475aa", "#b46d11", "#c94a5a", "#6d4aff"];
const DARK_COLORS = ["#34d399", "#38bdf8", "#fbbf24", "#fb7185", "#a78bfa"];

const MORPH = 48;
const MORPH_MS = 420;

export function NormalizedComparisonChart({
  report,
}: {
  report: ComparisonReport;
}) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const palette = isDark ? DARK_COLORS : LIGHT_COLORS;
  const still = stillness();

  const [scrub, setScrub] = useState<number | null>(null);
  const [focusedSymbol, setFocusedSymbol] = useState<string | null>(null);

  const seriesCount = Math.max(1, report.normalizedSeries.length);
  const last = Math.max(1, seriesCount - 1);

  // Extract aligned numeric series per asset and compute shared Y domain
  const { perAsset, domain } = useMemo(() => {
    let lo = Infinity;
    let hi = -Infinity;

    const extracted = report.assets.map((asset, idx) => {
      const values = report.normalizedSeries.map((pt) => {
        const raw = pt.values[asset.symbol];
        return typeof raw === "number" && Number.isFinite(raw) ? raw : 100;
      });
      for (const v of values) {
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      return {
        asset,
        color: palette[idx % palette.length],
        values: values.length >= 2 ? values : [100, 100],
      };
    });

    if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
      lo = 90;
      hi = 110;
    } else if (hi - lo < 0.001) {
      lo -= 5;
      hi += 5;
    }

    return { perAsset: extracted, domain: { lo, hi } };
  }, [report.assets, report.normalizedSeries, palette]);

  // Build Catmull-Rom curves on the shared domain
  const curves = useMemo(() => {
    return perAsset.map((item) => {
      const c = curve(item.values, 100, 40, 4, domain);
      const sampled = Array.from({ length: MORPH }, (_, i) =>
        c.at((i / (MORPH - 1)) * last),
      );
      return { ...item, c, sampled };
    });
  }, [perAsset, domain, last]);

  // 420ms Catmull-Rom line morph when period or asset list changes
  const morphKey = `${report.periodStart}:${report.periodEnd}:${report.assets.map((a) => a.cmcId).join(",")}`;
  const [m, setM] = useState(1);
  const prevPtsRef = useRef<Record<string, Pt[]> | null>(null);
  const onScreenRef = useRef<Record<string, Pt[]> | null>(null);
  const seenKeyRef = useRef(morphKey);

  useLayoutEffect(() => {
    if (seenKeyRef.current === morphKey) return;
    seenKeyRef.current = morphKey;
    if (still || !onScreenRef.current) return;
    prevPtsRef.current = onScreenRef.current;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / MORPH_MS);
      setM(1 - (1 - t) ** 4);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    setM(0);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [morphKey, still]);

  const morphing = m < 1 && scrub === null && !!prevPtsRef.current;

  const renderedCurves = curves.map((item) => {
    const prev = prevPtsRef.current?.[item.asset.symbol];
    const pts =
      morphing && prev && prev.length === MORPH
        ? item.sampled.map((pt, i) => {
            const prevPt = prev[i] ?? pt;
            return {
              x: mix(prevPt.x, pt.x, m),
              y: mix(prevPt.y, pt.y, m),
            };
          })
        : item.sampled;
    return {
      ...item,
      pts,
      d: morphing && prev ? trace(pts) : item.c.d,
    };
  });

  useLayoutEffect(() => {
    const snap: Record<string, Pt[]> = {};
    for (const r of renderedCurves) {
      snap[r.asset.symbol] = r.pts;
    }
    onScreenRef.current = snap;
  });

  const shown = scrub ?? last;
  const loIdx = Math.floor(shown);
  const hiIdx = Math.min(last, Math.ceil(shown));
  const frac = shown - loIdx;

  const activeTimestamp =
    report.normalizedSeries[Math.round(shown)]?.timestamp ?? report.periodEnd;

  // Baseline y for $100 reference hairline
  const baselineY =
    40 - 4 - ((100 - domain.lo) / (domain.hi - domain.lo || 1)) * (40 - 8);

  const onScrub = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    const t = clamp((e.clientX - r.left) / (r.width || 1), 0, 1);
    setScrub(t * last);
  };

  const guideX = (shown / last) * 100;

  return (
    <div className="bal !mb-0 !pb-0">
      <div className="bal-sheet">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="font-display text-[19px] font-semibold tracking-[-0.02em] text-[var(--ink)] m-0">
              If you put $100 in each coin
            </h3>
            <p className="text-[12.5px] text-[var(--muted)] font-mono-num m-0">
              {scrub === null
                ? `${formatScrubDate(report.periodStart)} → ${formatScrubDate(report.periodEnd)}`
                : `Inspecting ${formatScrubDate(activeTimestamp)}`}{" "}
              · Slide across the lines to compare any day
            </p>
          </div>
          <span className="rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1 font-mono-num text-[11px] text-[var(--muted-dark)]">
            Start = $100.00
          </span>
        </div>

        {/* Live Scrubbable Coin Readout Pills */}
        <div className="mt-4 flex flex-wrap gap-2">
          {renderedCurves.map((item) => {
            const val = mix(
              item.values[loIdx] ?? 100,
              item.values[hiIdx] ?? 100,
              frac,
            );
            const pct = val - 100;
            const isDim =
              focusedSymbol !== null && focusedSymbol !== item.asset.symbol;
            return (
              <button
                key={item.asset.cmcId}
                type="button"
                onMouseEnter={() => setFocusedSymbol(item.asset.symbol)}
                onMouseLeave={() => setFocusedSymbol(null)}
                onClick={() =>
                  setFocusedSymbol((prev) =>
                    prev === item.asset.symbol ? null : item.asset.symbol,
                  )
                }
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12.5px] transition-all cursor-pointer ${
                  focusedSymbol === item.asset.symbol
                    ? "border-[var(--ink)] bg-[var(--surface-elevated)]"
                    : "border-[var(--border)] bg-[var(--surface-elevated)]/65 hover:border-[var(--muted)]"
                } ${isDim ? "opacity-45" : "opacity-100"}`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: item.color }}
                  aria-hidden="true"
                />
                <TokenLogo
                  cmcId={item.asset.cmcId}
                  symbol={item.asset.symbol}
                  size={16}
                />
                <span className="font-semibold text-[var(--ink)]">
                  {item.asset.symbol}
                </span>
                <span className="font-mono-num font-semibold text-[var(--ink)]">
                  ${val.toFixed(2)}
                </span>
                <span
                  className="font-mono-num text-[11.5px] font-semibold"
                  style={{ color: pct >= 0 ? "var(--pos)" : "var(--neg)" }}
                >
                  {pct >= 0 ? "+" : "−"}
                  {Math.abs(pct).toFixed(1)}%
                </span>
              </button>
            );
          })}
        </div>

        {/* Multi-Token Scrubbable Catmull-Rom Plot */}
        <span
          className="bal-plot !h-[260px] sm:!h-[290px] !mb-2"
          data-scrub={scrub !== null || undefined}
          onPointerMove={onScrub}
          onPointerDown={onScrub}
          onPointerLeave={() => setScrub(null)}
        >
          <svg
            className="bal-line"
            viewBox="0 0 100 40"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {/* Subtle $100 starting baseline */}
            {baselineY >= 2 && baselineY <= 38 && (
              <line
                x1={0}
                x2={100}
                y1={baselineY}
                y2={baselineY}
                stroke="var(--border)"
                strokeDasharray="1.5 1.5"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            )}

            {renderedCurves.map((item) => {
              const isDim =
                focusedSymbol !== null && focusedSymbol !== item.asset.symbol;
              const isFocus = focusedSymbol === item.asset.symbol;
              return (
                <path
                  key={item.asset.cmcId}
                  d={item.d}
                  fill="none"
                  stroke={item.color}
                  strokeWidth={isFocus ? 3 : 2.25}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  style={{
                    opacity: isDim ? 0.22 : 1,
                    transition: "opacity 0.2s ease, stroke-width 0.2s ease",
                  }}
                />
              );
            })}
          </svg>

          {/* Scrub vertical hairline */}
          <i className="bal-guide" style={{ left: `${guideX}%` }} />

          {/* Exact-on-curve circular dots per coin */}
          {renderedCurves.map((item) => {
            const dot =
              (morphing ? item.pts[MORPH - 1] : item.c.at(shown)) ?? {
                x: 100,
                y: 20,
              };
            const isDim =
              focusedSymbol !== null && focusedSymbol !== item.asset.symbol;
            return (
              <i
                key={item.asset.cmcId}
                className="bal-tip"
                style={
                  {
                    left: `${dot.x}%`,
                    "--tip": (dot.y / 40).toFixed(4),
                    background: item.color,
                    opacity: isDim ? 0.2 : 1,
                    boxShadow: `0 0 0 2.5px var(--surface), 0 0 0 4px color-mix(in srgb, ${item.color} 35%, transparent)`,
                  } as React.CSSProperties
                }
              />
            );
          })}
        </span>
      </div>
    </div>
  );
}
