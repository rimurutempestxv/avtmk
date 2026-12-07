"use client";

import type React from "react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { TokenLogo } from "@/components/ui/token-logo";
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

export function AssetPriceChart({
  symbol,
  name,
  cmcId,
  points,
  days,
  onDaysChange,
  onRefresh,
  dataMode,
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

  const [raw, setRaw] = useState(0);
  const [phase, setPhase] = useState<"idle" | "hold" | "work">("idle");
  const [scrub, setScrub] = useState<number | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const still = stillness();
  const { box, k } = useGooScale();

  useEffect(() => () => window.clearTimeout(off.current), []);

  // Extract valid numeric points in chronological order
  const validPoints = useMemo(() => {
    return points
      .map((p) => ({
        timestamp: p.timestamp,
        price: p.priceUsd ? Number(p.priceUsd) : NaN,
      }))
      .filter((p) => Number.isFinite(p.price) && p.price > 0);
  }, [points]);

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
  const shown = scrub ?? last;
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

  const morphing = m < 1 && scrub === null && !!fromRef.current;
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

  // Continuous pointer scrub along plot
  const onScrub = (e: React.PointerEvent) => {
    if (grab.current?.on || phase === "work") return;
    const r = e.currentTarget.getBoundingClientRect();
    const t = clamp((e.clientX - r.left) / (r.width || 1), 0, 1);
    setScrub(t * last);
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
  const scrubDate = formatScrubDate(timestamps[Math.round(shown)]);

  const periodHigh = Math.max(...series);
  const periodLow = Math.min(...series);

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
          {/* Header: Token identity + Live Scrubbable Price & Change */}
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
                  {dataMode === "LIVE" ? "Live CMC" : "Demo"}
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
                  {scrub === null ? activeSpanLabel : scrubDate}
                </span>
              </p>
            </div>

            <div className="flex flex-col items-start sm:items-end gap-1 text-[12px] font-mono-num text-[var(--muted)]">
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
              <span className="text-[11px] font-sans text-[var(--muted)]">
                Slide line to inspect · Pull down to refresh
              </span>
            </div>
          </div>

          {/* Scrubbable Catmull-Rom Curve Plot */}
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
