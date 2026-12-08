"use client";

import type React from "react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { TokenLogo } from "@/components/ui/token-logo";
import { formatUsdCompact } from "@/components/ui/format";
import {
  clamp,
  curve,
  formatScrubDate,
  formatSignedCrypto,
  mix,
  splitCryptoMoney,
  stillness,
  trace,
  useElasticSpring,
  useGooScale,
  zoomOf,
} from "@/components/charts/elastic-curve";
import type { DataMode, HistoricalQuotePoint } from "@/src/shared/types";

const DOTS = 6;
const CORNER = 24;
const MORPH = 48;
const MORPH_MS = 420;
const SQUASH = 8;
const GROW = 110;
const DEADZONE = 4;

const PERIOD_WINDOWS = [
  { days: 7, label: "7D", span: "past 7 days" },
  { days: 30, label: "30D", span: "past 30 days" },
  { days: 90, label: "90D", span: "past 90 days" },
  { days: 365, label: "1Y", span: "past year" },
] as const;

type ChartMode = "simple" | "trader";

interface TraderCandle {
  timestamp: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  sma7: number | null;
  sma20: number | null;
}

function computeSma(values: number[], period: number): Array<number | null> {
  return values.map((_, idx) => {
    if (idx < period - 1) return null;
    let sum = 0;
    for (let j = idx - period + 1; j <= idx; j++) {
      sum += values[j] ?? 0;
    }
    return sum / period;
  });
}

function computeMaxDrawdownPct(values: number[]): number {
  let peak = values[0] ?? 0;
  let maxDd = 0;
  for (const v of values) {
    if (v > peak) peak = v;
    if (peak > 0) {
      const dd = ((v - peak) / peak) * 100;
      if (dd < maxDd) maxDd = dd;
    }
  }
  return maxDd;
}

function computeAnnualizedVolPct(values: number[]): number {
  if (values.length < 3) return 0;
  const rets: number[] = [];
  for (let i = 1; i < values.length; i++) {
    const prev = values[i - 1] ?? 0;
    const curr = values[i] ?? 0;
    if (prev > 0 && curr > 0) {
      rets.push(Math.log(curr / prev));
    }
  }
  if (rets.length < 2) return 0;
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const variance =
    rets.reduce((acc, r) => acc + (r - mean) ** 2, 0) / (rets.length - 1);
  return Math.sqrt(variance * 365) * 100;
}

export function AssetPriceChart({
  symbol,
  name,
  cmcId,
  points,
  days,
  onDaysChange,
  onRefresh,
  dataMode,
  initialMode = "simple",
  resistance = 50,
  threshold = 58,
  spin = 50,
  dots = DOTS,
  corner = CORNER,
}: {
  symbol: string;
  name?: string;
  cmcId?: number;
  points: HistoricalQuotePoint[];
  days: number;
  onDaysChange?: (days: number) => void;
  onRefresh?: () => Promise<unknown> | void;
  dataMode: DataMode;
  initialMode?: ChartMode;
  resistance?: number;
  threshold?: number;
  spin?: number;
  dots?: number;
  corner?: number;
}) {
  const scroll = useRef<HTMLDivElement | null>(null);
  const grab = useRef<{
    x: number;
    y: number;
    from: number;
    on: boolean;
  } | null>(null);
  const off = useRef(0);

  const [mode, setMode] = useState<ChartMode>(initialMode);
  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);
  const [showSma7, setShowSma7] = useState(true);
  const [showSma20, setShowSma20] = useState(true);
  const [showLevels, setShowLevels] = useState(true);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const [raw, setRaw] = useState(0);
  const [phase, setPhase] = useState<"idle" | "hold" | "work">("idle");
  const [scrub, setScrub] = useState<number | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const still = stillness();
  const { box, k } = useGooScale();

  useEffect(() => () => window.clearTimeout(off.current), []);

  // Extract valid numeric points in chronological order (preserving real CMC OHLCV when present)
  const validPoints = useMemo(() => {
    return points
      .map((p) => {
        const close = p.closeUsd
          ? Number(p.closeUsd)
          : p.priceUsd
            ? Number(p.priceUsd)
            : NaN;
        const open = p.openUsd ? Number(p.openUsd) : NaN;
        const high = p.highUsd ? Number(p.highUsd) : NaN;
        const low = p.lowUsd ? Number(p.lowUsd) : NaN;
        return {
          timestamp: p.timestamp,
          price: close,
          open: Number.isFinite(open) && open > 0 ? open : null,
          high: Number.isFinite(high) && high > 0 ? high : null,
          low: Number.isFinite(low) && low > 0 ? low : null,
          volume: p.volume24hUsd ? Number(p.volume24hUsd) : 0,
        };
      })
      .filter((p) => Number.isFinite(p.price) && p.price > 0);
  }, [points]);

  const hasRealOhlcv = useMemo(
    () =>
      validPoints.some(
        (p) => p.open !== null && p.high !== null && p.low !== null
      ),
    [validPoints]
  );

  const series = useMemo(() => {
    const first = validPoints[0];
    if (validPoints.length >= 2) return validPoints.map((p) => p.price);
    if (first) return [first.price, first.price];
    return [0, 0];
  }, [validPoints]);

  const timestamps = useMemo(() => {
    const first = validPoints[0];
    if (validPoints.length >= 2) return validPoints.map((p) => p.timestamp);
    if (first) return [first.timestamp, first.timestamp];
    return ["", ""];
  }, [validPoints]);

  // Trader candles + technical indicators (SMA 7, SMA 20, High/Low, Drawdown, Volatility)
  const traderData = useMemo(() => {
    const closes = series;
    const sma7 = computeSma(closes, 7);
    const sma20 = computeSma(closes, 20);
    const candles: TraderCandle[] = closes.map((close, idx) => {
      const vp = validPoints[idx];
      const open =
        vp?.open ?? (idx > 0 ? (closes[idx - 1] ?? close) : close);
      const bodyMax = Math.max(open, close);
      const bodyMin = Math.min(open, close);
      const move = Math.abs(close - open);
      const wickPad = Math.max(move * 0.28, close * 0.0045);
      return {
        timestamp: timestamps[idx] ?? "",
        open,
        high: vp?.high !== null && vp?.high !== undefined ? Math.max(vp.high, bodyMax) : bodyMax + wickPad,
        low: vp?.low !== null && vp?.low !== undefined ? Math.min(vp.low, bodyMin) : Math.max(0, bodyMin - wickPad),
        close,
        volume: vp?.volume ?? 0,
        sma7: sma7[idx] ?? null,
        sma20: sma20[idx] ?? null,
      };
    });

    const maxHigh = Math.max(...candles.map((x) => x.high), 1e-9);
    const minLow = Math.min(...candles.map((x) => x.low));
    const maxVol = Math.max(...candles.map((x) => x.volume), 0);
    const maxDrawdown = computeMaxDrawdownPct(closes);
    const annVol = computeAnnualizedVolPct(closes);

    return { candles, maxHigh, minLow, maxVol, maxDrawdown, annVol };
  }, [series, timestamps, validPoints]);

  // Pull-to-refresh rubber saturation + spring rebound
  const R = 700 - (resistance / 100) * 380;
  const drawn = (R * raw) / (R + raw);
  const target = phase === "work" ? threshold : phase === "hold" ? drawn : 0;
  const sprung = useElasticSpring(target, 58, still || phase === "hold");
  const at = Math.max(0, sprung);
  const grow =
    sprung >= 0 ? GROW * Math.tanh(sprung / GROW) : Math.max(-SQUASH, sprung);

  const p = clamp(at / threshold, 0, 1);
  const armed = p >= 1;

  // Continuous reading along the curve
  const last = Math.max(1, series.length - 1);
  const shown =
    mode === "trader" && hoverIdx !== null
      ? clamp(hoverIdx, 0, last)
      : (scrub ?? last);
  const lo = Math.floor(shown);
  const hi = Math.min(last, Math.ceil(shown));
  const value = mix(series[lo] ?? 0, series[hi] ?? 0, shown - lo);
  const startPrice = series[0] ?? 0;
  const change = value - startPrice;
  const up = change >= 0;
  const pct = startPrice > 0 ? (change / startPrice) * 100 : 0;

  // Catmull-Rom spline + 420ms line morph across window changes or refreshes
  const c = useMemo(() => curve(series, 100, 40, 4), [series]);
  const goal = useMemo(
    () => ({
      pts: Array.from({ length: MORPH }, (_, i) =>
        c.at((i / (MORPH - 1)) * last),
      ),
      value,
      change,
      pct,
    }),
    [c, last, value, change, pct],
  );

  const seriesKey = `${days}:${series.length}:${series[0]?.toFixed(4)}:${series[last]?.toFixed(4)}:${refreshTick}`;
  const [m, setM] = useState(1);
  const fromRef = useRef<typeof goal | null>(null);
  const onScreenRef = useRef<typeof goal | null>(null);
  const seenKeyRef = useRef(seriesKey);

  useLayoutEffect(() => {
    if (seenKeyRef.current === seriesKey) return;
    seenKeyRef.current = seriesKey;
    if (still || !onScreenRef.current) return;
    fromRef.current = onScreenRef.current;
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
  }, [seriesKey, still]);

  const morphing =
    mode === "simple" && m < 1 && scrub === null && !!fromRef.current;
  const prevGoal = fromRef.current;
  const show =
    morphing && prevGoal
      ? {
          pts: goal.pts.map((pt, i) => {
            const prevPt = prevGoal.pts[i] ?? pt;
            return {
              x: mix(prevPt.x, pt.x, m),
              y: mix(prevPt.y, pt.y, m),
            };
          }),
          value: mix(prevGoal.value, value, m),
          change: mix(prevGoal.change, change, m),
          pct: mix(prevGoal.pct, pct, m),
        }
      : goal;

  useLayoutEffect(() => {
    onScreenRef.current = show;
  });

  const [whole, cents] = splitCryptoMoney(show.value);

  // Pull-to-refresh pointer handlers
  const triggerRefresh = () => {
    setPhase("work");
    setScrub(null);
    setHoverIdx(null);
    window.clearTimeout(off.current);
    const maybePromise = onRefresh?.();
    const minWait = new Promise((resolve) => {
      off.current = window.setTimeout(resolve, 780);
    });
    Promise.allSettled([minWait, Promise.resolve(maybePromise)]).then(() => {
      setRefreshTick((n) => n + 1);
      setPhase("idle");
    });
  };

  const onStart = (e: React.PointerEvent) => {
    if (mode === "trader") return;
    const sc = scroll.current;
    if (!sc || phase === "work" || sc.scrollTop > 0) return;
    grab.current = { x: e.clientX, y: e.clientY, from: zoomOf(sc), on: false };
  };

  const onMove = (e: React.PointerEvent) => {
    const g = grab.current;
    if (!g) return;
    const dy = (e.clientY - g.y) / g.from;
    const dx = (e.clientX - g.x) / g.from;

    if (!g.on) {
      if (dy < -DEADZONE) {
        grab.current = null;
        return;
      }
      if (Math.abs(dx) > DEADZONE && Math.abs(dx) > Math.abs(dy)) {
        grab.current = null;
        return;
      }
      if (dy < DEADZONE) return;
      g.on = true;
      (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
      setScrub(null);
    }

    setPhase("hold");
    setRaw(Math.max(0, dy));
  };

  const onDone = () => {
    const g = grab.current;
    if (!g) return;
    grab.current = null;
    setRaw(0);
    if (!g.on) return;
    if (armed) triggerRefresh();
    else setPhase("idle");
  };

  // Continuous pointer scrub along simple plot
  const onScrub = (e: React.PointerEvent) => {
    if (grab.current?.on || phase === "work") return;
    const r = e.currentTarget.getBoundingClientRect();
    const t = clamp((e.clientX - r.left) / (r.width || 1), 0, 1);
    setScrub(t * last);
  };

  // Trader crosshair scrub
  const onTraderMove = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    const usableW = Math.max(1, r.width);
    const t = clamp((e.clientX - r.left) / usableW, 0, 1);
    const idx = Math.round(t * (traderData.candles.length - 1));
    setHoverIdx(clamp(idx, 0, traderData.candles.length - 1));
  };

  const n = Math.max(3, Math.min(10, Math.round(dots)));
  const ring = 12 + (n - DOTS) * 1.3;
  const spread = phase === "work" ? ring : ring + 3 - p * 3;
  const turn = phase === "work" ? 0 : p * 220;
  const dot =
    (morphing ? show.pts[MORPH - 1] : c.at(shown)) ?? { x: 100, y: 20 };

  const activeWinIndex = Math.max(
    0,
    PERIOD_WINDOWS.findIndex((w) => w.days === days),
  );
  const activeSpanLabel =
    PERIOD_WINDOWS[activeWinIndex]?.span ?? `past ${days} days`;
  const isInspecting =
    mode === "simple" ? scrub !== null : hoverIdx !== null;
  const scrubDate = formatScrubDate(timestamps[Math.round(shown)]);

  const periodHigh = Math.max(...series);
  const periodLow = Math.min(...series);
  const activeCandle =
    traderData.candles[hoverIdx ?? traderData.candles.length - 1] ??
    traderData.candles[0];

  // Trader SVG geometry (viewBox 0 0 720 260)
  const svgW = 720;
  const priceTop = 16;
  const priceH = traderData.maxVol > 0 ? 176 : 226;
  const volTop = 204;
  const volH = 44;
  const chartLeft = 8;
  const chartRight = 640;
  const chartW = chartRight - chartLeft;
  const ySpan = traderData.maxHigh - traderData.minLow || 1;
  const yOfPrice = (price: number) =>
    priceTop + (1 - (price - traderData.minLow) / ySpan) * priceH;
  const xOfIndex = (idx: number) =>
    traderData.candles.length <= 1
      ? chartLeft + chartW / 2
      : chartLeft + (idx / (traderData.candles.length - 1)) * chartW;

  const sma7Path = useMemo(() => {
    let d = "";
    traderData.candles.forEach((cItem, i) => {
      if (cItem.sma7 === null) return;
      const x = xOfIndex(i);
      const y = yOfPrice(cItem.sma7);
      d += `${d ? " L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
    });
    return d;
  }, [traderData]);

  const sma20Path = useMemo(() => {
    let d = "";
    traderData.candles.forEach((cItem, i) => {
      if (cItem.sma20 === null) return;
      const x = xOfIndex(i);
      const y = yOfPrice(cItem.sma20);
      d += `${d ? " L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
    });
    return d;
  }, [traderData]);

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((frac) => {
    const val = traderData.maxHigh - frac * ySpan;
    return { val, y: priceTop + frac * priceH };
  });

  const candleWidth = clamp(
    (chartW / Math.max(10, traderData.candles.length)) * 0.58,
    2.5,
    12,
  );

  return (
    <div
      className="bal"
      ref={box}
      data-phase={phase}
      data-armed={armed}
      data-flat={still || undefined}
      style={
        {
          "--at": `${at.toFixed(2)}px`,
          "--grow": `${(SQUASH + grow).toFixed(2)}px`,
          "--p": p.toFixed(3),
          "--rpm": `${(3000 - (spin / 100) * 1200).toFixed(0)}ms`,
          "--k": k,
          "--bal-r": `${clamp(corner, 0, 40)}px`,
          "--bal-tab-r": `${Math.min(16, clamp(corner, 0, 40) * 0.62).toFixed(2)}px`,
        } as React.CSSProperties
      }
    >
      {/* 6-dot pull-to-refresh turning ring */}
      <div className="bal-goo" aria-hidden={phase === "idle"}>
        {Array.from({ length: n }, (_, i) => {
          const a = (((i / n) * 360 + turn) * Math.PI) / 180;
          return (
            <span
              key={i}
              className="bal-drop"
              style={
                {
                  "--dx": (Math.sin(a) * spread).toFixed(2),
                  "--dy": (-Math.cos(a) * spread).toFixed(2),
                } as React.CSSProperties
              }
            />
          );
        })}
      </div>

      <div
        className="bal-scroll"
        ref={scroll}
        tabIndex={0}
        role="group"
        aria-label={`${name ?? symbol} price chart. Drag across line to inspect prices, or press Enter to refresh.`}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          if (phase !== "work") triggerRefresh();
        }}
        onPointerDown={onStart}
        onPointerMove={onMove}
        onPointerUp={onDone}
        onPointerCancel={onDone}
        onLostPointerCapture={onDone}
      >
        <div className="bal-sheet">
          {/* Header: Token identity + Live Scrubbable Price + Simple / Trader Switch */}
          <div className="bal-head">
            <div>
              <div className="flex items-center gap-2 mb-2">
                {cmcId ? (
                  <TokenLogo cmcId={cmcId} symbol={symbol} size={22} />
                ) : null}
                <span className="font-display text-[14px] font-semibold text-[var(--ink)]">
                  {name ? `${name} (${symbol})` : symbol}
                </span>
                <span className="font-mono-num text-[11px] rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-2 py-0.5 text-[var(--muted)]">
                  {dataMode === "LIVE"
                    ? hasRealOhlcv && mode === "trader"
                      ? "Live CMC OHLCV"
                      : "Live CMC"
                    : "Demo"}
                </span>
              </div>

              <p className="bal-sum">
                <span className="bal-cur">$</span>
                {whole}
                <span className="bal-dec">{cents}</span>
              </p>

              <p className="bal-move" data-up={up}>
                <span>
                  {formatSignedCrypto(show.change, show.value)} ·{" "}
                  {Math.abs(show.pct).toFixed(2)}%
                </span>
                <span className="bal-when">
                  {!isInspecting ? activeSpanLabel : scrubDate}
                </span>
              </p>
            </div>

            <div className="flex flex-col items-start sm:items-end gap-2">
              {/* Simple / Trader Mode Switch */}
              <div
                role="tablist"
                aria-label="Chart mode"
                className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] p-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "simple"}
                  onClick={() => {
                    setMode("simple");
                    setHoverIdx(null);
                  }}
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
                  onClick={() => {
                    setMode("trader");
                    setScrub(null);
                  }}
                  className={`rounded-full px-3 py-1 text-[12px] font-semibold transition-colors cursor-pointer border-0 ${
                    mode === "trader"
                      ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)]"
                      : "bg-transparent text-[var(--muted-dark)] hover:text-[var(--ink)]"
                  }`}
                >
                  Trader
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[12px] font-mono-num text-[var(--muted)]">
                <span>
                  High:{" "}
                  <strong className="text-[var(--ink)] font-semibold">
                    ${splitCryptoMoney(periodHigh).join("")}
                  </strong>
                </span>
                <span>
                  Low:{" "}
                  <strong className="text-[var(--ink)] font-semibold">
                    ${splitCryptoMoney(periodLow).join("")}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {mode === "simple" ? (
            /* Simple View: Smooth Catmull-Rom Scrubbable Curve */
            <>
              <span
                className="bal-plot"
                data-up={up}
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
                  <path
                    className="bal-curve"
                    d={morphing ? trace(show.pts) : c.d}
                  />
                </svg>
                <i className="bal-guide" style={{ left: `${dot.x}%` }} />
                <i
                  className="bal-tip"
                  style={
                    {
                      left: `${dot.x}%`,
                      "--tip": (dot.y / 40).toFixed(4),
                    } as React.CSSProperties
                  }
                />
              </span>
              <p className="text-[11.5px] text-[var(--muted)] m-0 mb-3 text-right">
                Slide line to inspect · Pull down to refresh
              </p>
            </>
          ) : (
            /* Trader View: Candlesticks + SMA 7 / SMA 20 + Support/Resistance + Volume */
            <div className="mt-4 mb-4 space-y-3">
              {/* Indicator Toggles & Live OHLC Telemetry */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[var(--border-soft)] bg-[var(--surface-elevated)]/65 px-3.5 py-2.5 text-[11.5px] font-mono-num">
                <div className="flex flex-wrap items-center gap-3">
                  {activeCandle && (
                    <>
                      <span className="text-[var(--muted)]">
                        O{" "}
                        <strong className="text-[var(--ink)]">
                          ${splitCryptoMoney(activeCandle.open).join("")}
                        </strong>
                      </span>
                      <span className="text-[var(--muted)]">
                        H{" "}
                        <strong className="text-[var(--ink)]">
                          ${splitCryptoMoney(activeCandle.high).join("")}
                        </strong>
                      </span>
                      <span className="text-[var(--muted)]">
                        L{" "}
                        <strong className="text-[var(--ink)]">
                          ${splitCryptoMoney(activeCandle.low).join("")}
                        </strong>
                      </span>
                      <span className="text-[var(--muted)]">
                        C{" "}
                        <strong className="text-[var(--ink)]">
                          ${splitCryptoMoney(activeCandle.close).join("")}
                        </strong>
                      </span>
                      {activeCandle.volume > 0 && (
                        <span className="text-[var(--muted)]">
                          Vol{" "}
                          <strong className="text-[var(--ink)]">
                            {formatUsdCompact(activeCandle.volume)}
                          </strong>
                        </span>
                      )}
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowSma7((v) => !v)}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border cursor-pointer transition-opacity ${
                      showSma7
                        ? "border-amber-500/45 bg-amber-500/15 text-amber-600 dark:text-amber-300"
                        : "border-[var(--border)] bg-transparent text-[var(--muted)] opacity-55"
                    }`}
                  >
                    SMA 7
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSma20((v) => !v)}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border cursor-pointer transition-opacity ${
                      showSma20
                        ? "border-sky-500/45 bg-sky-500/15 text-sky-600 dark:text-sky-300"
                        : "border-[var(--border)] bg-transparent text-[var(--muted)] opacity-55"
                    }`}
                  >
                    SMA 20
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLevels((v) => !v)}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border cursor-pointer transition-opacity ${
                      showLevels
                        ? "border-[var(--ink)]/30 bg-[var(--surface)] text-[var(--ink)]"
                        : "border-[var(--border)] bg-transparent text-[var(--muted)] opacity-55"
                    }`}
                  >
                    S/R Levels
                  </button>
                </div>
              </div>

              {/* Trader SVG Canvas */}
              <div
                className="relative w-full h-[265px] sm:h-[295px] rounded-[16px] border border-[var(--border-soft)] bg-[var(--bg)]/60 overflow-hidden cursor-crosshair"
                onPointerMove={onTraderMove}
                onPointerDown={onTraderMove}
                onPointerLeave={() => setHoverIdx(null)}
              >
                <svg
                  viewBox={`0 0 ${svgW} 260`}
                  preserveAspectRatio="none"
                  className="w-full h-full block"
                >
                  {/* Horizontal Grid & Right Price Axis */}
                  {yTicks.map((tick, i) => (
                    <g key={i}>
                      <line
                        x1={chartLeft}
                        x2={chartRight}
                        y1={tick.y}
                        y2={tick.y}
                        stroke="var(--border-soft)"
                        strokeDasharray="3 3"
                        strokeWidth={1}
                      />
                      <text
                        x={chartRight + 8}
                        y={tick.y + 3.5}
                        fill="var(--muted)"
                        fontSize="10"
                        fontFamily="var(--font-mono)"
                      >
                        {formatUsdCompact(tick.val)}
                      </text>
                    </g>
                  ))}

                  {/* Support & Resistance Lines */}
                  {showLevels && (
                    <>
                      <line
                        x1={chartLeft}
                        x2={chartRight}
                        y1={yOfPrice(periodHigh)}
                        y2={yOfPrice(periodHigh)}
                        stroke="var(--pos)"
                        strokeOpacity={0.45}
                        strokeDasharray="4 4"
                        strokeWidth={1}
                      />
                      <line
                        x1={chartLeft}
                        x2={chartRight}
                        y1={yOfPrice(periodLow)}
                        y2={yOfPrice(periodLow)}
                        stroke="var(--neg)"
                        strokeOpacity={0.45}
                        strokeDasharray="4 4"
                        strokeWidth={1}
                      />
                    </>
                  )}

                  {/* Volume Histogram Bars */}
                  {traderData.maxVol > 0 &&
                    traderData.candles.map((cItem, idx) => {
                      const x = xOfIndex(idx);
                      const barH = Math.max(
                        1,
                        (cItem.volume / traderData.maxVol) * volH,
                      );
                      const isGreen = cItem.close >= cItem.open;
                      return (
                        <rect
                          key={`vol-${idx}`}
                          x={x - candleWidth / 2}
                          y={volTop + volH - barH}
                          width={candleWidth}
                          height={barH}
                          rx={1}
                          fill={isGreen ? "var(--pos)" : "var(--neg)"}
                          fillOpacity={hoverIdx === idx ? 0.65 : 0.25}
                        />
                      );
                    })}

                  {/* OHLC Candlesticks */}
                  {traderData.candles.map((cItem, idx) => {
                    const x = xOfIndex(idx);
                    const yHigh = yOfPrice(cItem.high);
                    const yLow = yOfPrice(cItem.low);
                    const yOpen = yOfPrice(cItem.open);
                    const yClose = yOfPrice(cItem.close);
                    const isGreen = cItem.close >= cItem.open;
                    const color = isGreen ? "var(--pos)" : "var(--neg)";
                    const top = Math.min(yOpen, yClose);
                    const bodyH = Math.max(1.8, Math.abs(yClose - yOpen));
                    return (
                      <g key={`c-${idx}`}>
                        <line
                          x1={x}
                          x2={x}
                          y1={yHigh}
                          y2={yLow}
                          stroke={color}
                          strokeWidth={1.25}
                          strokeOpacity={0.85}
                        />
                        <rect
                          x={x - candleWidth / 2}
                          y={top}
                          width={candleWidth}
                          height={bodyH}
                          rx={1}
                          fill={color}
                          fillOpacity={hoverIdx === idx ? 1 : 0.85}
                        />
                      </g>
                    );
                  })}

                  {/* Moving Average Overlays */}
                  {showSma7 && sma7Path && (
                    <path
                      d={sma7Path}
                      fill="none"
                      stroke="#f59e0b"
                      strokeWidth={1.7}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  {showSma20 && sma20Path && (
                    <path
                      d={sma20Path}
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth={1.7}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}

                  {/* Crosshair */}
                  {hoverIdx !== null && activeCandle && (
                    <>
                      <line
                        x1={xOfIndex(hoverIdx)}
                        x2={xOfIndex(hoverIdx)}
                        y1={priceTop}
                        y2={traderData.maxVol > 0 ? volTop + volH : priceTop + priceH}
                        stroke="var(--ink)"
                        strokeOpacity={0.3}
                        strokeDasharray="3 3"
                        strokeWidth={1}
                      />
                      <line
                        x1={chartLeft}
                        x2={chartRight}
                        y1={yOfPrice(activeCandle.close)}
                        y2={yOfPrice(activeCandle.close)}
                        stroke="var(--ink)"
                        strokeOpacity={0.22}
                        strokeDasharray="3 3"
                        strokeWidth={1}
                      />
                    </>
                  )}
                </svg>
              </div>

              {/* Trader Metrics Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[12px]">
                <div className="rounded-[12px] border border-[var(--border-soft)] bg-[var(--surface-elevated)]/50 px-3 py-2">
                  <span className="block text-[11px] text-[var(--muted)]">
                    SMA 7
                  </span>
                  <span className="font-mono-num font-semibold text-amber-600 dark:text-amber-300">
                    {activeCandle?.sma7
                      ? `$${splitCryptoMoney(activeCandle.sma7).join("")}`
                      : "N/A"}
                  </span>
                </div>
                <div className="rounded-[12px] border border-[var(--border-soft)] bg-[var(--surface-elevated)]/50 px-3 py-2">
                  <span className="block text-[11px] text-[var(--muted)]">
                    SMA 20
                  </span>
                  <span className="font-mono-num font-semibold text-sky-600 dark:text-sky-300">
                    {activeCandle?.sma20
                      ? `$${splitCryptoMoney(activeCandle.sma20).join("")}`
                      : "N/A"}
                  </span>
                </div>
                <div className="rounded-[12px] border border-[var(--border-soft)] bg-[var(--surface-elevated)]/50 px-3 py-2">
                  <span className="block text-[11px] text-[var(--muted)]">
                    Max Drawdown
                  </span>
                  <span className="font-mono-num font-semibold text-[var(--neg)]">
                    {traderData.maxDrawdown.toFixed(2)}%
                  </span>
                </div>
                <div className="rounded-[12px] border border-[var(--border-soft)] bg-[var(--surface-elevated)]/50 px-3 py-2">
                  <span className="block text-[11px] text-[var(--muted)]">
                    Annualized Vol
                  </span>
                  <span className="font-mono-num font-semibold text-[var(--ink)]">
                    {traderData.annVol.toFixed(1)}%
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Sliding Time Window Track */}
          {onDaysChange && (
            <div
              className="bal-win"
              role="group"
              aria-label="Time window"
              style={
                {
                  "--win": activeWinIndex,
                  "--win-n": PERIOD_WINDOWS.length,
                } as React.CSSProperties
              }
            >
              <span className="bal-win-pill" aria-hidden="true" />
              {PERIOD_WINDOWS.map((wdw) => {
                const isOn = wdw.days === days;
                return (
                  <button
                    key={wdw.days}
                    type="button"
                    className="bal-win-btn"
                    data-on={isOn || undefined}
                    aria-pressed={isOn}
                    onClick={() => {
                      if (isOn) return;
                      setScrub(null);
                      setHoverIdx(null);
                      onDaysChange(wdw.days);
                    }}
                  >
                    {wdw.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
