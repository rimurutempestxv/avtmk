"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTheme } from "next-themes";
import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  type IChartApi,
  type UTCTimestamp,
} from "lightweight-charts";
import { Maximize2, Minimize2, RotateCcw } from "lucide-react";
import { formatUsdCompact } from "@/components/ui/format";
import {
  cryptoDecimals,
  splitCryptoMoney,
} from "@/components/charts/elastic-curve";

export interface TraderOhlcvBar {
  timestamp: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  sma7: number | null;
  sma20: number | null;
  ema50: number | null;
}

type SeriesStyle = "candles" | "hollow" | "area";

function toUtcTimestamp(iso: string, fallbackIndex: number): UTCTimestamp {
  const ms = Date.parse(iso);
  if (Number.isFinite(ms)) {
    return Math.floor(ms / 1000) as UTCTimestamp;
  }
  return (1_700_000_000 + fallbackIndex * 86_400) as UTCTimestamp;
}

export function TradingViewTraderChart({
  symbol,
  bars,
  periodHigh,
  periodLow,
  maxDrawdown,
  annVol,
  hasRealOhlcv,
  onHoverBar,
}: {
  symbol: string;
  bars: TraderOhlcvBar[];
  periodHigh: number;
  periodLow: number;
  maxDrawdown: number;
  annVol: number;
  hasRealOhlcv: boolean;
  onHoverBar?: (bar: TraderOhlcvBar | null) => void;
}) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartApiRef = useRef<IChartApi | null>(null);
  const onHoverRef = useRef(onHoverBar);
  onHoverRef.current = onHoverBar;

  const [seriesStyle, setSeriesStyle] = useState<SeriesStyle>("candles");
  const [showSma7, setShowSma7] = useState(true);
  const [showSma20, setShowSma20] = useState(true);
  const [showEma50, setShowEma50] = useState(false);
  const [showVol, setShowVol] = useState(true);
  const [showLevels, setShowLevels] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [hovered, setHovered] = useState<TraderOhlcvBar | null>(null);

  // Deduplicate and strictly sort ascending by UTC timestamp (required by TradingView Lightweight Charts)
  const prepared = useMemo(() => {
    const byTime = new Map<number, TraderOhlcvBar & { time: UTCTimestamp }>();
    bars.forEach((b, idx) => {
      const t = toUtcTimestamp(b.timestamp, idx);
      byTime.set(t, { ...b, time: t });
    });
    return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
  }, [bars]);

  const latestBar = prepared[prepared.length - 1] ?? null;
  const activeBar = hovered ?? latestBar;
  const hasVolume = useMemo(
    () => prepared.some((b) => b.volume > 0),
    [prepared]
  );

  const precision = useMemo(() => {
    const refPrice = latestBar?.close ?? 1;
    return cryptoDecimals(refPrice);
  }, [latestBar]);
  const minMove = Number((1 / Math.pow(10, precision)).toFixed(precision));

  useEffect(() => {
    const el = containerRef.current;
    if (!el || prepared.length === 0) return;

    const bg = isDark ? "#0d0d0f" : "#ffffff";
    const textColor = isDark ? "#a1a1aa" : "#52525b";
    const gridColor = isDark ? "rgba(255, 255, 255, 0.05)" : "rgba(0, 0, 0, 0.06)";
    const borderColor = isDark ? "#232328" : "#e4e4e7";
    const crosshairColor = isDark ? "rgba(255, 255, 255, 0.35)" : "rgba(0, 0, 0, 0.35)";
    const upColor = isDark ? "#34d399" : "#0f8a5f";
    const downColor = isDark ? "#fb7185" : "#d14357";

    const chartHeight = expanded ? 500 : 350;

    const chart = createChart(el, {
      width: el.clientWidth || 640,
      height: chartHeight,
      layout: {
        background: { type: ColorType.Solid, color: bg },
        textColor,
        fontFamily: "var(--font-mono), ui-monospace, monospace",
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: gridColor },
        horzLines: { color: gridColor },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: crosshairColor,
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: isDark ? "#27272a" : "#18181b",
        },
        horzLine: {
          color: crosshairColor,
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: isDark ? "#27272a" : "#18181b",
        },
      },
      rightPriceScale: {
        borderColor,
        scaleMargins: {
          top: 0.08,
          bottom: showVol && hasVolume ? 0.24 : 0.08,
        },
      },
      timeScale: {
        borderColor,
        timeVisible: false,
        secondsVisible: false,
        rightOffset: 4,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: false,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
      },
    });

    chartApiRef.current = chart;

    const priceFormat = {
      type: "price" as const,
      precision,
      minMove,
    };

    // Main Price Series (Candles / Hollow Candles / Area)
    const mainSeries =
      seriesStyle === "area"
        ? chart.addSeries(AreaSeries, {
            lineColor: upColor,
            topColor: isDark
              ? "rgba(52, 211, 153, 0.24)"
              : "rgba(15, 138, 95, 0.2)",
            bottomColor: "rgba(52, 211, 153, 0.0)",
            lineWidth: 2,
            priceFormat,
          })
        : chart.addSeries(CandlestickSeries, {
            upColor: seriesStyle === "hollow" ? "transparent" : upColor,
            downColor,
            borderUpColor: upColor,
            borderDownColor: downColor,
            wickUpColor: upColor,
            wickDownColor: downColor,
            borderVisible: true,
            priceFormat,
          });

    if (seriesStyle === "area") {
      mainSeries.setData(
        prepared.map((b) => ({
          time: b.time,
          value: b.close,
        }))
      );
    } else {
      mainSeries.setData(
        prepared.map((b) => ({
          time: b.time,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
        }))
      );
    }

    // Support & Resistance Price Lines
    if (showLevels && periodHigh > 0 && periodLow > 0) {
      mainSeries.createPriceLine({
        price: periodHigh,
        color: upColor,
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "Resistance",
      });
      mainSeries.createPriceLine({
        price: periodLow,
        color: downColor,
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "Support",
      });
    }

    // Volume Histogram Overlay
    if (showVol && hasVolume) {
      const volSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: "volume" },
        priceScaleId: "",
      });
      volSeries.priceScale().applyOptions({
        scaleMargins: {
          top: 0.78,
          bottom: 0,
        },
      });
      volSeries.setData(
        prepared.map((b) => ({
          time: b.time,
          value: b.volume,
          color:
            b.close >= b.open
              ? isDark
                ? "rgba(52, 211, 153, 0.32)"
                : "rgba(15, 138, 95, 0.28)"
              : isDark
                ? "rgba(251, 113, 133, 0.32)"
                : "rgba(209, 67, 87, 0.28)",
        }))
      );
    }

    // SMA 7 Overlay
    if (showSma7) {
      const sma7Data = prepared
        .filter((b) => b.sma7 !== null)
        .map((b) => ({ time: b.time, value: b.sma7 as number }));
      if (sma7Data.length > 0) {
        const sma7Line = chart.addSeries(LineSeries, {
          color: "#f59e0b",
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        sma7Line.setData(sma7Data);
      }
    }

    // SMA 20 Overlay
    if (showSma20) {
      const sma20Data = prepared
        .filter((b) => b.sma20 !== null)
        .map((b) => ({ time: b.time, value: b.sma20 as number }));
      if (sma20Data.length > 0) {
        const sma20Line = chart.addSeries(LineSeries, {
          color: "#38bdf8",
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        sma20Line.setData(sma20Data);
      }
    }

    // EMA 50 Overlay
    if (showEma50) {
      const ema50Data = prepared
        .filter((b) => b.ema50 !== null)
        .map((b) => ({ time: b.time, value: b.ema50 as number }));
      if (ema50Data.length > 0) {
        const ema50Line = chart.addSeries(LineSeries, {
          color: "#a78bfa",
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        ema50Line.setData(ema50Data);
      }
    }

    chart.timeScale().fitContent();

    // Crosshair subscription for live OHLCV telemetry
    const barByTime = new Map<number, TraderOhlcvBar>();
    prepared.forEach((b) => barByTime.set(b.time, b));

    chart.subscribeCrosshairMove((param) => {
      if (!param.time || typeof param.time !== "number") {
        setHovered(null);
        onHoverRef.current?.(null);
        return;
      }
      const matched = barByTime.get(param.time) ?? null;
      setHovered(matched);
      onHoverRef.current?.(matched);
    });

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      chart.applyOptions({
        width: Math.max(260, Math.floor(entry.contentRect.width)),
      });
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      chartApiRef.current = null;
    };
  }, [
    prepared,
    isDark,
    seriesStyle,
    showSma7,
    showSma20,
    showEma50,
    showVol,
    showLevels,
    hasVolume,
    expanded,
    periodHigh,
    periodLow,
    precision,
    minMove,
  ]);

  const candleDeltaPct =
    activeBar && activeBar.open > 0
      ? ((activeBar.close - activeBar.open) / activeBar.open) * 100
      : 0;

  return (
    <div className="mt-4 mb-4 space-y-3">
      {/* Pro TradingView-Style Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[var(--border-soft)] bg-[var(--surface-elevated)]/70 px-3 py-2">
        {/* Series Type Switcher */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--surface)] p-0.5">
            {(
              [
                { id: "candles", label: "Candles" },
                { id: "hollow", label: "Hollow" },
                { id: "area", label: "Area" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSeriesStyle(opt.id)}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer border-0 transition-colors ${
                  seriesStyle === opt.id
                    ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)]"
                    : "bg-transparent text-[var(--muted)] hover:text-[var(--ink)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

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
            onClick={() => setShowEma50((v) => !v)}
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border cursor-pointer transition-opacity ${
              showEma50
                ? "border-violet-500/45 bg-violet-500/15 text-violet-600 dark:text-violet-300"
                : "border-[var(--border)] bg-transparent text-[var(--muted)] opacity-55"
            }`}
          >
            EMA 50
          </button>
          {hasVolume && (
            <button
              type="button"
              onClick={() => setShowVol((v) => !v)}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border cursor-pointer transition-opacity ${
                showVol
                  ? "border-[var(--ink)]/30 bg-[var(--surface)] text-[var(--ink)]"
                  : "border-[var(--border)] bg-transparent text-[var(--muted)] opacity-55"
              }`}
            >
              Vol
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowLevels((v) => !v)}
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border cursor-pointer transition-opacity ${
              showLevels
                ? "border-[var(--ink)]/30 bg-[var(--surface)] text-[var(--ink)]"
                : "border-[var(--border)] bg-transparent text-[var(--muted)] opacity-55"
            }`}
          >
            S/R
          </button>
        </div>

        {/* Fit Zoom & Expand Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => chartApiRef.current?.timeScale().fitContent()}
            title="Reset zoom & fit all candles"
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Fit
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? "Compact height" : "Expand chart"}
            aria-label={expanded ? "Compact chart height" : "Expand chart height"}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            {expanded ? (
              <Minimize2 className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-3 w-3" aria-hidden="true" />
            )}
            {expanded ? "Compact" : "Expand"}
          </button>
        </div>
      </div>

      {/* Interactive TradingView Lightweight Charts Canvas with Floating OHLCV Legend */}
      <div className="relative rounded-[16px] border border-[var(--border)] overflow-hidden bg-[var(--bg)]">
        {/* Live OHLCV Legend Overlay */}
        {activeBar && (
          <div className="pointer-events-none absolute top-2.5 left-3 right-16 z-10 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono-num">
            <span className="font-semibold text-[var(--ink)]">
              {symbol}/USD · 1D
            </span>
            <span className="text-[var(--muted)]">
              O{" "}
              <strong className="text-[var(--ink)]">
                ${splitCryptoMoney(activeBar.open).join("")}
              </strong>
            </span>
            <span className="text-[var(--muted)]">
              H{" "}
              <strong className="text-[var(--ink)]">
                ${splitCryptoMoney(activeBar.high).join("")}
              </strong>
            </span>
            <span className="text-[var(--muted)]">
              L{" "}
              <strong className="text-[var(--ink)]">
                ${splitCryptoMoney(activeBar.low).join("")}
              </strong>
            </span>
            <span className="text-[var(--muted)]">
              C{" "}
              <strong
                style={{
                  color: candleDeltaPct >= 0 ? "var(--pos)" : "var(--neg)",
                }}
              >
                ${splitCryptoMoney(activeBar.close).join("")} (
                {candleDeltaPct >= 0 ? "+" : ""}
                {candleDeltaPct.toFixed(2)}%)
              </strong>
            </span>
            {activeBar.volume > 0 && (
              <span className="text-[var(--muted)]">
                Vol{" "}
                <strong className="text-[var(--ink)]">
                  {formatUsdCompact(activeBar.volume)}
                </strong>
              </span>
            )}
          </div>
        )}

        <div
          ref={containerRef}
          className="w-full"
          style={{ height: expanded ? 500 : 350 }}
        />
      </div>

      {/* Bottom Trader Telemetry + Usage Hint */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[12px]">
        <div className="rounded-[12px] border border-[var(--border-soft)] bg-[var(--surface-elevated)]/50 px-3 py-2">
          <span className="block text-[11px] text-[var(--muted)]">SMA 7</span>
          <span className="font-mono-num font-semibold text-amber-600 dark:text-amber-300">
            {activeBar?.sma7
              ? `$${splitCryptoMoney(activeBar.sma7).join("")}`
              : "N/A"}
          </span>
        </div>
        <div className="rounded-[12px] border border-[var(--border-soft)] bg-[var(--surface-elevated)]/50 px-3 py-2">
          <span className="block text-[11px] text-[var(--muted)]">SMA 20</span>
          <span className="font-mono-num font-semibold text-sky-600 dark:text-sky-300">
            {activeBar?.sma20
              ? `$${splitCryptoMoney(activeBar.sma20).join("")}`
              : "N/A"}
          </span>
        </div>
        <div className="rounded-[12px] border border-[var(--border-soft)] bg-[var(--surface-elevated)]/50 px-3 py-2">
          <span className="block text-[11px] text-[var(--muted)]">
            Max Drawdown
          </span>
          <span className="font-mono-num font-semibold text-[var(--neg)]">
            {maxDrawdown.toFixed(2)}%
          </span>
        </div>
        <div className="rounded-[12px] border border-[var(--border-soft)] bg-[var(--surface-elevated)]/50 px-3 py-2">
          <span className="block text-[11px] text-[var(--muted)]">
            Annualized Vol
          </span>
          <span className="font-mono-num font-semibold text-[var(--ink)]">
            {annVol.toFixed(1)}%
          </span>
        </div>
      </div>

      <p className="text-[11px] text-[var(--muted)] m-0 flex flex-wrap items-center justify-between gap-2">
        <span>Scroll to zoom · Drag to pan · Drag price axis to scale</span>
        <span className="font-mono-num">
          TradingView Lightweight Charts ·{" "}
          {hasRealOhlcv ? "Live CMC OHLCV" : "CMC Historical"}
        </span>
      </p>
    </div>
  );
}
