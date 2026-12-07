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

type CompareChartMode = "simple" | "trader";

function calcMaxDrawdown(vals: number[]): number {
  let peak = vals[0] ?? 100;
  let dd = 0;
  for (const v of vals) {
    if (v > peak) peak = v;
    if (peak > 0) {
      const cur = ((v - peak) / peak) * 100;
      if (cur < dd) dd = cur;
    }
  }
  return dd;
}

export function NormalizedComparisonChart({
  report,
}: {
  report: ComparisonReport;
}) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const palette = isDark ? DARK_COLORS : LIGHT_COLORS;
  const still = stillness();

  const [mode, setMode] = useState<CompareChartMode>("simple");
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
      const safeValues = values.length >= 2 ? values : [100, 100];
      return {
        asset,
        color: palette[idx % palette.length] ?? "#34d399",
        values: safeValues,
        maxDrawdown: calcMaxDrawdown(safeValues),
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

  // Leader spread for Trader view
  const liveRanked = useMemo(() => {
    return renderedCurves
      .map((item) => {
        const val = mix(
          item.values[loIdx] ?? 100,
          item.values[hiIdx] ?? 100,
          frac,
        );
        return {
          symbol: item.asset.symbol,
          color: item.color,
          val,
          pct: val - 100,
          maxDrawdown: item.maxDrawdown,
        };
      })
      .sort((a, b) => b.pct - a.pct);
  }, [renderedCurves, loIdx, hiIdx, frac]);

  const leaderSpread =
    liveRanked.length >= 2
      ? (liveRanked[0]?.pct ?? 0) - (liveRanked[1]?.pct ?? 0)
      : 0;

  // Trader grid SVG geometry
  const tSvgW = 720;
  const tSvgH = 260;
  const tTop = 16;
  const tH = 224;
  const tLeft = 8;
  const tRight = 650;
  const tW = tRight - tLeft;
  const dSpan = domain.hi - domain.lo || 1;
  const tY = (val: number) => tTop + (1 - (val - domain.lo) / dSpan) * tH;
  const tX = (idx: number) =>
    last <= 0 ? tLeft : tLeft + (idx / last) * tW;
  const pctTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => {
    const v = domain.hi - f * dSpan;
    return { pct: v - 100, y: tTop + f * tH };
  });

  return (
    <div className="bal !mb-0 !pb-0">
      <div className="bal-sheet">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="font-display text-[19px] font-semibold tracking-[-0.02em] text-[var(--ink)] m-0">
              {mode === "simple"
                ? "If you put $100 in each coin"
                : "Relative Return & Spread Chart"}
            </h3>
            <p className="text-[12.5px] text-[var(--muted)] font-mono-num m-0">
              {scrub === null
                ? `${formatScrubDate(report.periodStart)} to ${formatScrubDate(report.periodEnd)}`
                : `Inspecting ${formatScrubDate(activeTimestamp)}`}{" "}
              · Slide across the lines to compare any day
            </p>
          </div>

          <div className="flex items-center gap-2">
            {/* Simple / Trader Toggle */}
            <div
              role="tablist"
              aria-label="Comparison chart mode"
              className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === "simple"}
                onClick={() => setMode("simple")}
                className={`rounded-full px-3 py-1 text-[12px] font-semibold transition-colors cursor-pointer border-0 ${
                  mode === "simple"
                    ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)]"
                    : "bg-transparent text-[var(--muted-dark)] hover:text-[var(--ink)]"
                }`}
              >
                Simple
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "trader"}
                onClick={() => setMode("trader")}
                className={`rounded-full px-3 py-1 text-[12px] font-semibold transition-colors cursor-pointer border-0 ${
                  mode === "trader"
                    ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)]"
                    : "bg-transparent text-[var(--muted-dark)] hover:text-[var(--ink)]"
                }`}
              >
                Trader
              </button>
            </div>
          </div>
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

        {mode === "simple" ? (
          /* Simple View: Smooth Catmull-Rom Multi-Coin Plot */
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

            <i className="bal-guide" style={{ left: `${guideX}%` }} />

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
        ) : (
          /* Trader View: Relative Return Grid, Zero-Line, Spread & Drawdown Telemetry */
          <div className="mt-4 space-y-3">
            <div
              className="relative w-full h-[265px] sm:h-[295px] rounded-[16px] border border-[var(--border-soft)] bg-[var(--bg)]/60 overflow-hidden cursor-crosshair"
              onPointerMove={onScrub}
              onPointerDown={onScrub}
              onPointerLeave={() => setScrub(null)}
            >
              <svg
                viewBox={`0 0 ${tSvgW} ${tSvgH}`}
                preserveAspectRatio="none"
                className="w-full h-full block"
              >
                {/* Percentage Gridlines & Right Axis */}
                {pctTicks.map((tk, idx) => (
                  <g key={idx}>
                    <line
                      x1={tLeft}
                      x2={tRight}
                      y1={tk.y}
                      y2={tk.y}
                      stroke="var(--border-soft)"
                      strokeDasharray="3 3"
                      strokeWidth={1}
                    />
                    <text
                      x={tRight + 8}
                      y={tk.y + 3.5}
                      fill="var(--muted)"
                      fontSize="10"
                      fontFamily="var(--font-mono)"
                    >
                      {tk.pct >= 0 ? "+" : ""}
                      {tk.pct.toFixed(1)}%
                    </text>
                  </g>
                ))}

                {/* Bold 0% Reference Line */}
                {tY(100) >= tTop && tY(100) <= tTop + tH && (
                  <line
                    x1={tLeft}
                    x2={tRight}
                    y1={tY(100)}
                    y2={tY(100)}
                    stroke="var(--ink)"
                    strokeOpacity={0.35}
                    strokeWidth={1.2}
                  />
                )}

                {/* Per-Coin Return Paths */}
                {renderedCurves.map((item) => {
                  const isDim =
                    focusedSymbol !== null &&
                    focusedSymbol !== item.asset.symbol;
                  const pts = item.values.map((v, i) => ({
                    x: tX(i),
                    y: tY(v),
                  }));
                  return (
                    <path
                      key={item.asset.cmcId}
                      d={trace(pts)}
                      fill="none"
                      stroke={item.color}
                      strokeWidth={
                        focusedSymbol === item.asset.symbol ? 2.8 : 2.1
                      }
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{
                        opacity: isDim ? 0.2 : 1,
                        transition: "opacity 0.2s ease",
                      }}
                    />
                  );
                })}

                {/* Crosshair + Active Points */}
                {scrub !== null && (
                  <>
                    <line
                      x1={tX(shown)}
                      x2={tX(shown)}
                      y1={tTop}
                      y2={tTop + tH}
                      stroke="var(--ink)"
                      strokeOpacity={0.35}
                      strokeDasharray="3 3"
                      strokeWidth={1}
                    />
                    {renderedCurves.map((item) => {
                      const val = mix(
                        item.values[loIdx] ?? 100,
                        item.values[hiIdx] ?? 100,
                        frac,
                      );
                      return (
                        <circle
                          key={`pt-${item.asset.cmcId}`}
                          cx={tX(shown)}
                          cy={tY(val)}
                          r={4}
                          fill={item.color}
                          stroke="var(--surface)"
                          strokeWidth={1.5}
                        />
                      );
                    })}
                  </>
                )}
              </svg>
            </div>

            {/* Trader Comparison Spread Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[12px]">
              <div className="rounded-[12px] border border-[var(--border-soft)] bg-[var(--surface-elevated)]/50 px-3 py-2">
                <span className="block text-[11px] text-[var(--muted)]">
                  Current Leader
                </span>
                <span className="font-mono-num font-semibold text-[var(--ink)]">
                  {liveRanked[0]?.symbol ?? "N/A"}{" "}
                  <span style={{ color: (liveRanked[0]?.pct ?? 0) >= 0 ? "var(--pos)" : "var(--neg)" }}>
                    {(liveRanked[0]?.pct ?? 0) >= 0 ? "+" : ""}
                    {(liveRanked[0]?.pct ?? 0).toFixed(1)}%
                  </span>
                </span>
              </div>
              <div className="rounded-[12px] border border-[var(--border-soft)] bg-[var(--surface-elevated)]/50 px-3 py-2">
                <span className="block text-[11px] text-[var(--muted)]">
                  Lead Over #2
                </span>
                <span className="font-mono-num font-semibold text-[var(--pos)]">
                  +{leaderSpread.toFixed(2)}%
                </span>
              </div>
              {liveRanked.slice(0, 2).map((row) => (
                <div
                  key={`dd-${row.symbol}`}
                  className="rounded-[12px] border border-[var(--border-soft)] bg-[var(--surface-elevated)]/50 px-3 py-2"
                >
                  <span className="block text-[11px] text-[var(--muted)]">
                    {row.symbol} Max Dip
                  </span>
                  <span className="font-mono-num font-semibold text-[var(--neg)]">
                    {row.maxDrawdown.toFixed(2)}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
