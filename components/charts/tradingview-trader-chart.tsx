"use client";

import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
  type ISeriesApi,
  type Logical,
  type SeriesType,
  type UTCTimestamp,
} from "lightweight-charts";
import {
  ArrowDownRight,
  ArrowUpRight,
  Circle,
  CircleDot,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Minus,
  MousePointer2,
  RotateCcw,
  Square,
  Trash2,
  TrendingUp,
  Undo2,
} from "lucide-react";
import { formatUsdCompact } from "@/components/ui/format";
import {
  cryptoDecimals,
  splitCryptoMoney,
} from "@/components/charts/elastic-curve";
import {
  DOT_PRESETS,
  DRAWING_COLORS,
  buildDefaultTradeSetup,
  computeMoveMetrics,
  computeTradeMetrics,
  computeZoneRange,
  createDrawingId,
  drawingsStorageKey,
  estimateBarStepSeconds,
  loadSavedDrawings,
  logicalIndexToTime,
  saveDrawings,
  timeToLogicalIndex,
  type ChartDrawing,
  type DotKind,
  type DrawingAnchor,
  type DrawingTool,
} from "@/components/charts/trader-drawings";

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

type DragHandle =
  | { drawingId: string; part: "dot" }
  | { drawingId: string; part: "hline" }
  | { drawingId: string; part: "start" | "end" }
  | {
      drawingId: string;
      part: "entry" | "target" | "stop" | "left" | "right";
    };

interface DraftShape {
  tool: "trendline" | "rect" | "circle";
  start: DrawingAnchor;
  current: DrawingAnchor;
  startPx: { x: number; y: number };
  isDragging: boolean;
}

function toUtcTimestamp(iso: string, fallbackIndex: number): UTCTimestamp {
  const ms = Date.parse(iso);
  if (Number.isFinite(ms)) {
    return Math.floor(ms / 1000) as UTCTimestamp;
  }
  return (1_700_000_000 + fallbackIndex * 86_400) as UTCTimestamp;
}

function formatPriceBadge(price: number): string {
  return `$${splitCryptoMoney(price).join("")}`;
}

const TOOL_ITEMS: ReadonlyArray<{
  id: DrawingTool;
  label: string;
  hint: string;
  icon: typeof MousePointer2;
}> = [
  {
    id: "cursor",
    label: "Pan",
    hint: "Drag to pan, scroll to zoom, or click any shape to adjust handles",
    icon: MousePointer2,
  },
  {
    id: "dot",
    label: "Dot",
    hint: "Click anywhere on the chart to drop a Buy, Target, Stop, or Watch dot",
    icon: CircleDot,
  },
  {
    id: "trendline",
    label: "Line",
    hint: "Click and drag (or click two points) to draw a trendline with % move",
    icon: TrendingUp,
  },
  {
    id: "hline",
    label: "Level",
    hint: "Click any price to draw a full-width horizontal support or resistance line",
    icon: Minus,
  },
  {
    id: "rect",
    label: "Box",
    hint: "Click and drag (or click two corners) to mark a demand or supply zone",
    icon: Square,
  },
  {
    id: "circle",
    label: "Circle",
    hint: "Click and drag (or click two points) to circle a swing high, low, or pattern",
    icon: Circle,
  },
  {
    id: "long",
    label: "Long",
    hint: "Click an entry price to place a Long trade box with live Risk/Reward",
    icon: ArrowUpRight,
  },
  {
    id: "short",
    label: "Short",
    hint: "Click an entry price to place a Short trade box with live Risk/Reward",
    icon: ArrowDownRight,
  },
];

export function TradingViewTraderChart({
  symbol,
  cmcId,
  bars,
  periodHigh,
  periodLow,
  maxDrawdown,
  annVol,
  hasRealOhlcv,
  onHoverBar,
}: {
  symbol: string;
  cmcId?: number;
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
  const overlayRef = useRef<SVGSVGElement | null>(null);
  const chartApiRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<ISeriesApi<SeriesType> | null>(null);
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

  // Scope saved drawings privately to the connected wallet (or guest)
  const sessionQuery = useQuery<{
    data?: { user?: { walletAddress?: string } | null };
  }>({
    queryKey: ["auth-session"],
    queryFn: async () => {
      const res = await fetch("/api/auth/session");
      return res.json();
    },
    staleTime: 60_000,
  });
  const ownerScope =
    sessionQuery.data?.data?.user?.walletAddress ?? "guest";

  // Interactive Drawing & Trade-Planning State
  const storageKey = useMemo(
    () => drawingsStorageKey(cmcId, symbol, ownerScope),
    [cmcId, symbol, ownerScope]
  );
  const [activeTool, setActiveTool] = useState<DrawingTool>("cursor");
  const [activeColor, setActiveColor] = useState<string>("#38bdf8");
  const [activeDotKind, setActiveDotKind] = useState<DotKind>("entry");
  const [drawings, setDrawings] = useState<ChartDrawing[]>([]);
  const [historyStack, setHistoryStack] = useState<ChartDrawing[][]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showDrawings, setShowDrawings] = useState(true);
  const [draft, setDraft] = useState<DraftShape | null>(null);
  const [draggingHandle, setDraggingHandle] = useState<DragHandle | null>(null);
  const [paneSize, setPaneSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [, setViewportTick] = useState(0);
  const hydratedKeyRef = useRef<string | null>(null);

  // Deduplicate and strictly sort ascending by UTC timestamp (required by TradingView Lightweight Charts)
  const prepared = useMemo(() => {
    const byTime = new Map<number, TraderOhlcvBar & { time: UTCTimestamp }>();
    bars.forEach((b, idx) => {
      const t = toUtcTimestamp(b.timestamp, idx);
      byTime.set(t, { ...b, time: t });
    });
    return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
  }, [bars]);

  const preparedTimes = useMemo(() => prepared.map((b) => b.time), [prepared]);
  const barStepSec = useMemo(
    () => estimateBarStepSeconds(preparedTimes),
    [preparedTimes]
  );

  // Load persisted drawings per coin
  useEffect(() => {
    const loaded = loadSavedDrawings(storageKey);
    hydratedKeyRef.current = storageKey;
    setDrawings(loaded);
    setHistoryStack([]);
    setSelectedId(null);
    setDraft(null);
  }, [storageKey]);

  // Persist drawings whenever they change for the active coin
  useEffect(() => {
    if (hydratedKeyRef.current !== storageKey) return;
    saveDrawings(storageKey, drawings);
  }, [storageKey, drawings]);

  const commitDrawings = useCallback(
    (updater: (prev: ChartDrawing[]) => ChartDrawing[]) => {
      setDrawings((prev) => {
        const next = updater(prev);
        setHistoryStack((hist) => [...hist.slice(-24), prev]);
        return next;
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setHistoryStack((hist) => {
      if (hist.length === 0) return hist;
      const previous = hist[hist.length - 1];
      if (previous) {
        setDrawings(previous);
        setSelectedId(null);
      }
      return hist.slice(0, -1);
    });
  }, []);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedId) return;
    commitDrawings((prev) => prev.filter((d) => d.id !== selectedId));
    setSelectedId(null);
  }, [selectedId, commitDrawings]);

  const handleClearAll = useCallback(() => {
    if (drawings.length === 0) return;
    commitDrawings(() => []);
    setSelectedId(null);
    setDraft(null);
  }, [drawings.length, commitDrawings]);

  // Keyboard shortcuts: Esc, Delete/Backspace, Ctrl+Z
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        if (draft) {
          setDraft(null);
          return;
        }
        if (activeTool !== "cursor") {
          setActiveTool("cursor");
          return;
        }
        if (selectedId) {
          setSelectedId(null);
        }
        return;
      }

      if (isEditingText) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        if (historyStack.length > 0) {
          e.preventDefault();
          handleUndo();
        }
        return;
      }

      if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
        e.preventDefault();
        handleDeleteSelected();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [draft, activeTool, selectedId, historyStack.length, handleUndo, handleDeleteSelected]);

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

  const bumpViewport = useCallback(() => {
    const chart = chartApiRef.current;
    if (chart) {
      const size = chart.paneSize();
      setPaneSize((prev) =>
        prev.width === size.width && prev.height === size.height
          ? prev
          : { width: size.width, height: size.height }
      );
    }
    setViewportTick((n) => (n + 1) % 1_000_000);
  }, []);

  // Build TradingView Lightweight Chart instance
  useEffect(() => {
    const el = containerRef.current;
    if (!el || prepared.length === 0) return;

    const bg = isDark ? "#0d0d0f" : "#ffffff";
    const textColor = isDark ? "#a1a1aa" : "#52525b";
    const gridColor = isDark
      ? "rgba(255, 255, 255, 0.05)"
      : "rgba(0, 0, 0, 0.06)";
    const borderColor = isDark ? "#232328" : "#e4e4e7";
    const crosshairColor = isDark
      ? "rgba(255, 255, 255, 0.35)"
      : "rgba(0, 0, 0, 0.35)";
    const upColor = isDark ? "#34d399" : "#0f8a5f";
    const downColor = isDark ? "#fb7185" : "#d14357";

    const chartHeight = expanded ? 500 : 370;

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
        rightOffset: 8,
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

    mainSeriesRef.current = mainSeries;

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

    // Sync SVG drawing overlay on zoom, pan, resize, or vertical price-axis drag
    let rafId = 0;
    const scheduleSync = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        bumpViewport();
      });
    };

    const onVisibleRangeChange = () => scheduleSync();
    chart.timeScale().subscribeVisibleLogicalRangeChange(onVisibleRangeChange);

    // Also sync while dragging the right price axis or scrolling
    const onPointerOrWheel = (e: PointerEvent | WheelEvent) => {
      if (e instanceof WheelEvent || e.buttons > 0) {
        scheduleSync();
      }
    };
    el.addEventListener("pointermove", onPointerOrWheel, { passive: true });
    el.addEventListener("pointerup", scheduleSync, { passive: true });
    el.addEventListener("wheel", onPointerOrWheel, { passive: true });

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
      scheduleSync();
    });
    ro.observe(el);

    // Initial pane measurement after layout
    scheduleSync();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      el.removeEventListener("pointermove", onPointerOrWheel);
      el.removeEventListener("pointerup", scheduleSync);
      el.removeEventListener("wheel", onPointerOrWheel);
      chart
        .timeScale()
        .unsubscribeVisibleLogicalRangeChange(onVisibleRangeChange);
      ro.disconnect();
      chart.remove();
      chartApiRef.current = null;
      mainSeriesRef.current = null;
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
    bumpViewport,
  ]);

  // Coordinate projection helpers (data <-> screen pixels)
  const timeToX = useCallback(
    (timeSec: number): number | null => {
      const chart = chartApiRef.current;
      if (!chart || preparedTimes.length === 0) return null;
      const logical = timeToLogicalIndex(timeSec, preparedTimes, barStepSec);
      const coord = chart.timeScale().logicalToCoordinate(logical as Logical);
      return coord === null ? null : Number(coord);
    },
    [preparedTimes, barStepSec]
  );

  const priceToY = useCallback((price: number): number | null => {
    const series = mainSeriesRef.current;
    if (!series) return null;
    const coord = series.priceToCoordinate(price);
    return coord === null ? null : Number(coord);
  }, []);

  const clientPointToAnchor = useCallback(
    (clientX: number, clientY: number): {
      anchor: DrawingAnchor;
      x: number;
      y: number;
    } | null => {
      const chart = chartApiRef.current;
      const series = mainSeriesRef.current;
      const el = containerRef.current;
      if (!chart || !series || !el || preparedTimes.length === 0) return null;

      const rect = el.getBoundingClientRect();
      const maxW = paneSize.width > 0 ? paneSize.width : rect.width;
      const maxH = paneSize.height > 0 ? paneSize.height : rect.height;
      const x = Math.max(0, Math.min(maxW, clientX - rect.left));
      const y = Math.max(0, Math.min(maxH, clientY - rect.top));

      const logical = chart.timeScale().coordinateToLogical(x);
      const price = series.coordinateToPrice(y);
      if (logical === null || price === null) return null;

      const numPrice = Number(price);
      if (!Number.isFinite(numPrice) || numPrice <= 0) return null;

      const time = logicalIndexToTime(Number(logical), preparedTimes, barStepSec);
      return { anchor: { time, price: numPrice }, x, y };
    },
    [preparedTimes, barStepSec, paneSize.width, paneSize.height]
  );

  // Overlay pointer handlers for placing shapes/dots/trades
  const handleOverlayPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;

    // If clicking empty canvas in Pan mode, clear selection
    if (activeTool === "cursor") {
      return;
    }

    e.preventDefault();
    e.stopPropagation();

    const hit = clientPointToAnchor(e.clientX, e.clientY);
    if (!hit) return;

    // Ensure drawings are visible if user actively places one
    if (!showDrawings) setShowDrawings(true);

    // 1-click Dot marker
    if (activeTool === "dot") {
      const preset =
        DOT_PRESETS.find((p) => p.kind === activeDotKind) ?? DOT_PRESETS[0];
      const dotColor = preset?.color ?? activeColor;
      const dotLabel = preset?.shortLabel ?? "Point";
      const newDot: ChartDrawing = {
        id: createDrawingId("dot"),
        type: "dot",
        anchor: hit.anchor,
        color: dotColor,
        kind: activeDotKind,
        label: dotLabel,
      };
      commitDrawings((prev) => [...prev, newDot]);
      setSelectedId(newDot.id);
      return;
    }

    // 1-click Horizontal Level
    if (activeTool === "hline") {
      const newLine: ChartDrawing = {
        id: createDrawingId("lvl"),
        type: "hline",
        price: hit.anchor.price,
        color: activeColor,
        label: "Level",
      };
      commitDrawings((prev) => [...prev, newLine]);
      setSelectedId(newLine.id);
      return;
    }

    // 1-click Long or Short Trade Box (auto-switches back to Pan so handles can be dragged immediately)
    if (activeTool === "long" || activeTool === "short") {
      const chart = chartApiRef.current;
      const visibleRange = chart?.timeScale().getVisibleLogicalRange();
      const visibleBars = visibleRange
        ? Math.max(8, visibleRange.to - visibleRange.from)
        : Math.max(10, prepared.length);
      const spanBars = Math.max(3, Math.round(visibleBars * 0.2));
      const priceRangeHint =
        periodHigh > periodLow ? periodHigh - periodLow : undefined;

      const setup = buildDefaultTradeSetup({
        id: createDrawingId(activeTool),
        type: activeTool,
        entryAnchor: hit.anchor,
        spanSeconds: spanBars * barStepSec,
        priceRangeHint,
      });
      commitDrawings((prev) => [...prev, setup]);
      setSelectedId(setup.id);
      setActiveTool("cursor");
      return;
    }

    // 2-point tools (Trendline, Box/Zone, Circle)
    if (
      activeTool === "trendline" ||
      activeTool === "rect" ||
      activeTool === "circle"
    ) {
      if (draft && draft.tool === activeTool && !draft.isDragging) {
        const finished: ChartDrawing = {
          id: createDrawingId(activeTool),
          type: activeTool,
          start: draft.start,
          end: hit.anchor,
          color: activeColor,
          label:
            activeTool === "trendline"
              ? "Trend"
              : activeTool === "rect"
                ? "Zone"
                : "Pattern",
        };
        commitDrawings((prev) => [...prev, finished]);
        setSelectedId(finished.id);
        setDraft(null);
        return;
      }

      e.currentTarget.setPointerCapture?.(e.pointerId);
      setDraft({
        tool: activeTool,
        start: hit.anchor,
        current: hit.anchor,
        startPx: { x: hit.x, y: hit.y },
        isDragging: true,
      });
    }
  };

  const handleOverlayPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draft) return;
    const hit = clientPointToAnchor(e.clientX, e.clientY);
    if (!hit) return;
    setDraft((prev) => (prev ? { ...prev, current: hit.anchor } : null));
  };

  const handleOverlayPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draft || !draft.isDragging) return;
    const hit = clientPointToAnchor(e.clientX, e.clientY);
    if (!hit) {
      setDraft(null);
      return;
    }
    const dist = Math.hypot(
      hit.x - draft.startPx.x,
      hit.y - draft.startPx.y
    );

    // If dragged clearly (> 8px), finish immediately; otherwise wait for second click
    if (dist > 8) {
      const finished: ChartDrawing = {
        id: createDrawingId(draft.tool),
        type: draft.tool,
        start: draft.start,
        end: hit.anchor,
        color: activeColor,
        label:
          draft.tool === "trendline"
            ? "Trend"
            : draft.tool === "rect"
              ? "Zone"
              : "Pattern",
      };
      commitDrawings((prev) => [...prev, finished]);
      setSelectedId(finished.id);
      setDraft(null);
    } else {
      setDraft((prev) => (prev ? { ...prev, isDragging: false } : null));
    }
  };

  // Global drag listeners when dragging an existing drawing handle in Pan mode
  useEffect(() => {
    if (!draggingHandle) return;

    const onMove = (e: PointerEvent) => {
      const hit = clientPointToAnchor(e.clientX, e.clientY);
      if (!hit) return;
      const { anchor } = hit;

      setDrawings((prev) =>
        prev.map((d) => {
          if (d.id !== draggingHandle.drawingId) return d;

          if (d.type === "dot" && draggingHandle.part === "dot") {
            return { ...d, anchor };
          }
          if (d.type === "hline" && draggingHandle.part === "hline") {
            return { ...d, price: anchor.price };
          }
          if (
            (d.type === "trendline" ||
              d.type === "rect" ||
              d.type === "circle") &&
            (draggingHandle.part === "start" || draggingHandle.part === "end")
          ) {
            return draggingHandle.part === "start"
              ? { ...d, start: anchor }
              : { ...d, end: anchor };
          }
          if (d.type === "long" || d.type === "short") {
            if (draggingHandle.part === "target") {
              return { ...d, targetPrice: anchor.price };
            }
            if (draggingHandle.part === "stop") {
              return { ...d, stopPrice: anchor.price };
            }
            if (draggingHandle.part === "entry") {
              return { ...d, entryPrice: anchor.price };
            }
            if (draggingHandle.part === "left") {
              const minEnd = Math.max(d.endTime, anchor.time + barStepSec);
              return { ...d, startTime: anchor.time, endTime: minEnd };
            }
            if (draggingHandle.part === "right") {
              return {
                ...d,
                endTime: Math.max(d.startTime + barStepSec, anchor.time),
              };
            }
          }
          return d;
        })
      );
    };

    const onUp = () => {
      setDraggingHandle(null);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [draggingHandle, clientPointToAnchor, barStepSec]);

  const startHandleDrag = (
    e: React.PointerEvent,
    handle: DragHandle
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedId(handle.drawingId);
    // Snapshot state once before drag starts so Undo restores pre-drag state
    setHistoryStack((hist) => [...hist.slice(-24), drawings]);
    setDraggingHandle(handle);
  };

  const selectedDrawing = useMemo(
    () => drawings.find((d) => d.id === selectedId) ?? null,
    [drawings, selectedId]
  );

  const updateSelectedDrawing = (
    updater: (d: ChartDrawing) => ChartDrawing
  ) => {
    if (!selectedId) return;
    setDrawings((prev) =>
      prev.map((d) => (d.id === selectedId ? updater(d) : d))
    );
  };

  const activeToolMeta =
    TOOL_ITEMS.find((t) => t.id === activeTool) ?? TOOL_ITEMS[0];

  const candleDeltaPct =
    activeBar && activeBar.open > 0
      ? ((activeBar.close - activeBar.open) / activeBar.open) * 100
      : 0;

  const plotW = paneSize.width;
  const plotH = paneSize.height;

  // Render helper for a single drawing shape
  const renderDrawing = (d: ChartDrawing) => {
    const isSelected = d.id === selectedId;
    const interactiveClass =
      activeTool === "cursor" ? "pointer-events-auto" : "pointer-events-none";

    if (d.type === "dot") {
      const x = timeToX(d.anchor.time);
      const y = priceToY(d.anchor.price);
      if (x === null || y === null) return null;

      const badgeText = `${d.label ? `${d.label} ` : ""}${formatPriceBadge(d.anchor.price)}`;
      const pillW = Math.max(66, badgeText.length * 6.4 + 14);
      const placeLeft = plotW > 0 && x + pillW + 18 > plotW;
      const pillX = placeLeft ? x - pillW - 12 : x + 12;

      return (
        <g
          key={d.id}
          className={interactiveClass}
          onPointerDown={(e) => {
            if (activeTool !== "cursor") return;
            startHandleDrag(e, { drawingId: d.id, part: "dot" });
          }}
          style={{ cursor: activeTool === "cursor" ? "grab" : undefined }}
        >
          {/* Soft outer halo */}
          <circle
            cx={x}
            cy={y}
            r={isSelected ? 13 : 10}
            fill={d.color}
            fillOpacity={isSelected ? 0.28 : 0.18}
          />
          {/* Crisp ring + solid dot */}
          <circle
            cx={x}
            cy={y}
            r={5.5}
            fill={d.color}
            stroke={isDark ? "#0d0d0f" : "#ffffff"}
            strokeWidth={2}
          />
          {isSelected && (
            <circle
              cx={x}
              cy={y}
              r={9.5}
              fill="none"
              stroke={isDark ? "#ffffff" : "#18181b"}
              strokeWidth={1.25}
              strokeDasharray="3 2"
            />
          )}
          {/* Price + tag pill */}
          <rect
            x={pillX}
            y={y - 10}
            width={pillW}
            height={20}
            rx={6}
            fill={isDark ? "rgba(18,18,22,0.92)" : "rgba(255,255,255,0.94)"}
            stroke={d.color}
            strokeWidth={isSelected ? 1.5 : 1}
          />
          <text
            x={pillX + 7}
            y={y + 3.5}
            fill={isDark ? "#f4f4f5" : "#18181b"}
            fontSize={10.5}
            fontWeight={600}
            fontFamily="var(--font-mono), ui-monospace, monospace"
          >
            {badgeText}
          </text>
        </g>
      );
    }

    if (d.type === "hline") {
      const y = priceToY(d.price);
      if (y === null || plotW <= 0) return null;
      const labelText = `${d.label ? `${d.label} · ` : ""}${formatPriceBadge(d.price)}`;
      const pillW = Math.max(76, labelText.length * 6.4 + 16);

      return (
        <g
          key={d.id}
          className={interactiveClass}
          onPointerDown={(e) => {
            if (activeTool !== "cursor") return;
            startHandleDrag(e, { drawingId: d.id, part: "hline" });
          }}
          style={{
            cursor: activeTool === "cursor" ? "ns-resize" : undefined,
          }}
        >
          {/* Invisible fat hit target */}
          <line
            x1={0}
            y1={y}
            x2={plotW}
            y2={y}
            stroke="transparent"
            strokeWidth={14}
          />
          <line
            x1={0}
            y1={y}
            x2={plotW}
            y2={y}
            stroke={d.color}
            strokeWidth={isSelected ? 2 : 1.5}
            strokeDasharray="6 4"
          />
          <rect
            x={Math.max(8, plotW - pillW - 8)}
            y={y - 10}
            width={pillW}
            height={20}
            rx={6}
            fill={d.color}
          />
          <text
            x={Math.max(15, plotW - pillW)}
            y={y + 3.5}
            fill="#0a0a0c"
            fontSize={10.5}
            fontWeight={700}
            fontFamily="var(--font-mono), ui-monospace, monospace"
          >
            {labelText}
          </text>
        </g>
      );
    }

    if (d.type === "trendline") {
      const x1 = timeToX(d.start.time);
      const y1 = priceToY(d.start.price);
      const x2 = timeToX(d.end.time);
      const y2 = priceToY(d.end.price);
      if (x1 === null || y1 === null || x2 === null || y2 === null) return null;

      const move = computeMoveMetrics(d.start.price, d.end.price);
      const badge = `${move.deltaPct >= 0 ? "+" : ""}${move.deltaPct.toFixed(1)}%`;
      const midX = (x1 + x2) / 2;
      const midY = (y1 + y2) / 2;
      const pillW = Math.max(48, badge.length * 6.5 + 12);

      return (
        <g key={d.id} className={interactiveClass}>
          <line
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="transparent"
            strokeWidth={14}
            style={{ cursor: activeTool === "cursor" ? "pointer" : undefined }}
            onPointerDown={(e) => {
              if (activeTool !== "cursor") return;
              e.stopPropagation();
              setSelectedId(d.id);
            }}
          />
          <line
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={d.color}
            strokeWidth={isSelected ? 2.5 : 2}
            strokeLinecap="round"
            pointerEvents="none"
          />
          <rect
            x={midX - pillW / 2}
            y={midY - 22}
            width={pillW}
            height={18}
            rx={5}
            fill={isDark ? "rgba(18,18,22,0.9)" : "rgba(255,255,255,0.92)"}
            stroke={d.color}
            strokeWidth={1}
            pointerEvents="none"
          />
          <text
            x={midX}
            y={midY - 9.5}
            textAnchor="middle"
            fill={d.color}
            fontSize={10}
            fontWeight={700}
            fontFamily="var(--font-mono), ui-monospace, monospace"
            pointerEvents="none"
          >
            {badge}
          </text>
          {/* Draggable endpoints */}
          <circle
            cx={x1}
            cy={y1}
            r={isSelected ? 5.5 : 3.5}
            fill={isDark ? "#0d0d0f" : "#ffffff"}
            stroke={d.color}
            strokeWidth={2}
            style={{ cursor: activeTool === "cursor" ? "grab" : undefined }}
            onPointerDown={(e) => {
              if (activeTool !== "cursor") return;
              startHandleDrag(e, { drawingId: d.id, part: "start" });
            }}
          />
          <circle
            cx={x2}
            cy={y2}
            r={isSelected ? 5.5 : 3.5}
            fill={isDark ? "#0d0d0f" : "#ffffff"}
            stroke={d.color}
            strokeWidth={2}
            style={{ cursor: activeTool === "cursor" ? "grab" : undefined }}
            onPointerDown={(e) => {
              if (activeTool !== "cursor") return;
              startHandleDrag(e, { drawingId: d.id, part: "end" });
            }}
          />
        </g>
      );
    }

    if (d.type === "rect") {
      const x1 = timeToX(d.start.time);
      const y1 = priceToY(d.start.price);
      const x2 = timeToX(d.end.time);
      const y2 = priceToY(d.end.price);
      if (x1 === null || y1 === null || x2 === null || y2 === null) return null;

      const left = Math.min(x1, x2);
      const top = Math.min(y1, y2);
      const width = Math.max(4, Math.abs(x2 - x1));
      const height = Math.max(4, Math.abs(y2 - y1));
      const zone = computeZoneRange(d.start.price, d.end.price);
      const badge = `${d.label ? `${d.label} · ` : ""}${zone.rangePct.toFixed(1)}%`;

      return (
        <g key={d.id} className={interactiveClass}>
          <rect
            x={left}
            y={top}
            width={width}
            height={height}
            rx={4}
            fill={d.color}
            fillOpacity={isSelected ? 0.2 : 0.13}
            stroke={d.color}
            strokeWidth={isSelected ? 2 : 1.5}
            style={{ cursor: activeTool === "cursor" ? "pointer" : undefined }}
            onPointerDown={(e) => {
              if (activeTool !== "cursor") return;
              e.stopPropagation();
              setSelectedId(d.id);
            }}
          />
          {width > 42 && (
            <text
              x={left + 6}
              y={top + 13}
              fill={d.color}
              fontSize={10}
              fontWeight={700}
              fontFamily="var(--font-mono), ui-monospace, monospace"
              pointerEvents="none"
            >
              {badge}
            </text>
          )}
          {isSelected && (
            <>
              <circle
                cx={x1}
                cy={y1}
                r={5.5}
                fill={isDark ? "#0d0d0f" : "#ffffff"}
                stroke={d.color}
                strokeWidth={2}
                style={{ cursor: "nwse-resize" }}
                onPointerDown={(e) =>
                  startHandleDrag(e, { drawingId: d.id, part: "start" })
                }
              />
              <circle
                cx={x2}
                cy={y2}
                r={5.5}
                fill={isDark ? "#0d0d0f" : "#ffffff"}
                stroke={d.color}
                strokeWidth={2}
                style={{ cursor: "nwse-resize" }}
                onPointerDown={(e) =>
                  startHandleDrag(e, { drawingId: d.id, part: "end" })
                }
              />
            </>
          )}
        </g>
      );
    }

    if (d.type === "circle") {
      const x1 = timeToX(d.start.time);
      const y1 = priceToY(d.start.price);
      const x2 = timeToX(d.end.time);
      const y2 = priceToY(d.end.price);
      if (x1 === null || y1 === null || x2 === null || y2 === null) return null;

      const cx = (x1 + x2) / 2;
      const cy = (y1 + y2) / 2;
      const rx = Math.max(6, Math.abs(x2 - x1) / 2);
      const ry = Math.max(6, Math.abs(y2 - y1) / 2);

      return (
        <g key={d.id} className={interactiveClass}>
          <ellipse
            cx={cx}
            cy={cy}
            rx={rx}
            ry={ry}
            fill={d.color}
            fillOpacity={isSelected ? 0.18 : 0.1}
            stroke={d.color}
            strokeWidth={isSelected ? 2 : 1.6}
            style={{ cursor: activeTool === "cursor" ? "pointer" : undefined }}
            onPointerDown={(e) => {
              if (activeTool !== "cursor") return;
              e.stopPropagation();
              setSelectedId(d.id);
            }}
          />
          {d.label && rx > 22 && (
            <text
              x={cx}
              y={cy - ry - 5}
              textAnchor="middle"
              fill={d.color}
              fontSize={10}
              fontWeight={700}
              fontFamily="var(--font-mono), ui-monospace, monospace"
              pointerEvents="none"
            >
              {d.label}
            </text>
          )}
          {isSelected && (
            <>
              <circle
                cx={x1}
                cy={y1}
                r={5.5}
                fill={isDark ? "#0d0d0f" : "#ffffff"}
                stroke={d.color}
                strokeWidth={2}
                style={{ cursor: "grab" }}
                onPointerDown={(e) =>
                  startHandleDrag(e, { drawingId: d.id, part: "start" })
                }
              />
              <circle
                cx={x2}
                cy={y2}
                r={5.5}
                fill={isDark ? "#0d0d0f" : "#ffffff"}
                stroke={d.color}
                strokeWidth={2}
                style={{ cursor: "grab" }}
                onPointerDown={(e) =>
                  startHandleDrag(e, { drawingId: d.id, part: "end" })
                }
              />
            </>
          )}
        </g>
      );
    }

    // Long / Short TradingView-Style Risk-Reward Position Box
    if (d.type === "long" || d.type === "short") {
      const x1 = timeToX(d.startTime);
      const x2 = timeToX(d.endTime);
      const yEntry = priceToY(d.entryPrice);
      const yTarget = priceToY(d.targetPrice);
      const yStop = priceToY(d.stopPrice);

      if (
        x1 === null ||
        x2 === null ||
        yEntry === null ||
        yTarget === null ||
        yStop === null
      ) {
        return null;
      }

      const left = Math.min(x1, x2);
      const right = Math.max(x1, x2);
      const width = Math.max(48, right - left);
      const rewardTop = Math.min(yEntry, yTarget);
      const rewardH = Math.max(2, Math.abs(yEntry - yTarget));
      const riskTop = Math.min(yEntry, yStop);
      const riskH = Math.max(2, Math.abs(yEntry - yStop));

      const metrics = computeTradeMetrics(d);
      const rrText =
        metrics.riskReward !== null
          ? `1 : ${metrics.riskReward.toFixed(2)}`
          : "Adjust";
      const rewardLabel = `Target ${formatPriceBadge(d.targetPrice)} (${metrics.rewardPct >= 0 ? "+" : ""}${metrics.rewardPct.toFixed(1)}%)`;
      const stopLabel = `Stop ${formatPriceBadge(d.stopPrice)} (-${Math.abs(metrics.riskPct).toFixed(1)}%)`;
      const entryLabel = `${d.type === "long" ? "LONG" : "SHORT"} · ${formatPriceBadge(d.entryPrice)} · R:R ${rrText}`;

      const greenStroke = isDark ? "#34d399" : "#0f8a5f";
      const redStroke = isDark ? "#fb7185" : "#d14357";
      const entryStroke = isDark ? "#f4f4f5" : "#18181b";

      return (
        <g key={d.id} className={interactiveClass}>
          {/* Profit / Target Zone (Green) */}
          <rect
            x={left}
            y={rewardTop}
            width={width}
            height={rewardH}
            fill={greenStroke}
            fillOpacity={isSelected ? 0.24 : 0.16}
            stroke={greenStroke}
            strokeWidth={isSelected ? 1.5 : 1}
            style={{ cursor: activeTool === "cursor" ? "pointer" : undefined }}
            onPointerDown={(e) => {
              if (activeTool !== "cursor") return;
              e.stopPropagation();
              setSelectedId(d.id);
            }}
          />

          {/* Risk / Stop Zone (Red) */}
          <rect
            x={left}
            y={riskTop}
            width={width}
            height={riskH}
            fill={redStroke}
            fillOpacity={isSelected ? 0.24 : 0.16}
            stroke={redStroke}
            strokeWidth={isSelected ? 1.5 : 1}
            style={{ cursor: activeTool === "cursor" ? "pointer" : undefined }}
            onPointerDown={(e) => {
              if (activeTool !== "cursor") return;
              e.stopPropagation();
              setSelectedId(d.id);
            }}
          />

          {/* Entry Divider Line */}
          <line
            x1={left}
            y1={yEntry}
            x2={left + width}
            y2={yEntry}
            stroke={entryStroke}
            strokeWidth={1.75}
            pointerEvents="none"
          />

          {/* Compact Labels Inside / Near Zones */}
          <text
            x={left + 6}
            y={d.type === "long" ? yTarget + 13 : yTarget - 5}
            fill={greenStroke}
            fontSize={10}
            fontWeight={700}
            fontFamily="var(--font-mono), ui-monospace, monospace"
            pointerEvents="none"
          >
            {rewardLabel}
          </text>
          <text
            x={left + 6}
            y={d.type === "long" ? yStop - 5 : yStop + 13}
            fill={redStroke}
            fontSize={10}
            fontWeight={700}
            fontFamily="var(--font-mono), ui-monospace, monospace"
            pointerEvents="none"
          >
            {stopLabel}
          </text>

          {/* Center Entry + R:R Pill */}
          <rect
            x={left + 6}
            y={yEntry - 9}
            width={Math.min(Math.max(width - 12, 146), entryLabel.length * 6.1 + 14)}
            height={18}
            rx={5}
            fill={isDark ? "rgba(18,18,22,0.92)" : "rgba(255,255,255,0.94)"}
            stroke={isSelected ? entryStroke : "rgba(148,163,184,0.45)"}
            strokeWidth={1}
            pointerEvents="none"
          />
          <text
            x={left + 12}
            y={yEntry + 3.5}
            fill={isDark ? "#f4f4f5" : "#18181b"}
            fontSize={10}
            fontWeight={700}
            fontFamily="var(--font-mono), ui-monospace, monospace"
            pointerEvents="none"
          >
            {entryLabel}
          </text>

          {/* Draggable Target, Entry, Stop, Left & Right Handles */}
          {activeTool === "cursor" && (
            <>
              {/* Target drag bar + circle */}
              <line
                x1={left}
                y1={yTarget}
                x2={left + width}
                y2={yTarget}
                stroke="transparent"
                strokeWidth={12}
                style={{ cursor: "ns-resize" }}
                onPointerDown={(e) =>
                  startHandleDrag(e, { drawingId: d.id, part: "target" })
                }
              />
              <circle
                cx={left + width / 2}
                cy={yTarget}
                r={isSelected ? 5.5 : 4}
                fill={greenStroke}
                stroke={isDark ? "#0d0d0f" : "#ffffff"}
                strokeWidth={1.8}
                style={{ cursor: "ns-resize" }}
                onPointerDown={(e) =>
                  startHandleDrag(e, { drawingId: d.id, part: "target" })
                }
              />

              {/* Entry drag bar + circle */}
              <line
                x1={left}
                y1={yEntry}
                x2={left + width}
                y2={yEntry}
                stroke="transparent"
                strokeWidth={12}
                style={{ cursor: "ns-resize" }}
                onPointerDown={(e) =>
                  startHandleDrag(e, { drawingId: d.id, part: "entry" })
                }
              />
              <circle
                cx={left}
                cy={yEntry}
                r={isSelected ? 5.5 : 4}
                fill={entryStroke}
                stroke={isDark ? "#0d0d0f" : "#ffffff"}
                strokeWidth={1.8}
                style={{ cursor: "ew-resize" }}
                onPointerDown={(e) =>
                  startHandleDrag(e, { drawingId: d.id, part: "left" })
                }
              />
              <circle
                cx={left + width}
                cy={yEntry}
                r={isSelected ? 5.5 : 4}
                fill={entryStroke}
                stroke={isDark ? "#0d0d0f" : "#ffffff"}
                strokeWidth={1.8}
                style={{ cursor: "ew-resize" }}
                onPointerDown={(e) =>
                  startHandleDrag(e, { drawingId: d.id, part: "right" })
                }
              />

              {/* Stop drag bar + circle */}
              <line
                x1={left}
                y1={yStop}
                x2={left + width}
                y2={yStop}
                stroke="transparent"
                strokeWidth={12}
                style={{ cursor: "ns-resize" }}
                onPointerDown={(e) =>
                  startHandleDrag(e, { drawingId: d.id, part: "stop" })
                }
              />
              <circle
                cx={left + width / 2}
                cy={yStop}
                r={isSelected ? 5.5 : 4}
                fill={redStroke}
                stroke={isDark ? "#0d0d0f" : "#ffffff"}
                strokeWidth={1.8}
                style={{ cursor: "ns-resize" }}
                onPointerDown={(e) =>
                  startHandleDrag(e, { drawingId: d.id, part: "stop" })
                }
              />
            </>
          )}
        </g>
      );
    }

    return null;
  };

  // Render live dashed preview while drawing 2-point shapes
  const renderDraft = () => {
    if (!draft) return null;
    const x1 = timeToX(draft.start.time);
    const y1 = priceToY(draft.start.price);
    const x2 = timeToX(draft.current.time);
    const y2 = priceToY(draft.current.price);
    if (x1 === null || y1 === null || x2 === null || y2 === null) return null;

    if (draft.tool === "trendline") {
      const move = computeMoveMetrics(draft.start.price, draft.current.price);
      return (
        <g pointerEvents="none">
          <line
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={activeColor}
            strokeWidth={2}
            strokeDasharray="5 4"
          />
          <circle cx={x1} cy={y1} r={4} fill={activeColor} />
          <circle cx={x2} cy={y2} r={4} fill={activeColor} />
          <text
            x={(x1 + x2) / 2}
            y={(y1 + y2) / 2 - 10}
            textAnchor="middle"
            fill={activeColor}
            fontSize={10.5}
            fontWeight={700}
            fontFamily="var(--font-mono), ui-monospace, monospace"
          >
            {move.deltaPct >= 0 ? "+" : ""}
            {move.deltaPct.toFixed(1)}%
          </text>
        </g>
      );
    }

    if (draft.tool === "rect") {
      const left = Math.min(x1, x2);
      const top = Math.min(y1, y2);
      const width = Math.max(2, Math.abs(x2 - x1));
      const height = Math.max(2, Math.abs(y2 - y1));
      const zone = computeZoneRange(draft.start.price, draft.current.price);
      return (
        <g pointerEvents="none">
          <rect
            x={left}
            y={top}
            width={width}
            height={height}
            rx={4}
            fill={activeColor}
            fillOpacity={0.14}
            stroke={activeColor}
            strokeWidth={1.6}
            strokeDasharray="5 4"
          />
          <text
            x={left + 6}
            y={top + 14}
            fill={activeColor}
            fontSize={10}
            fontWeight={700}
            fontFamily="var(--font-mono), ui-monospace, monospace"
          >
            {zone.rangePct.toFixed(1)}%
          </text>
        </g>
      );
    }

    if (draft.tool === "circle") {
      const cx = (x1 + x2) / 2;
      const cy = (y1 + y2) / 2;
      const rx = Math.max(4, Math.abs(x2 - x1) / 2);
      const ry = Math.max(4, Math.abs(y2 - y1) / 2);
      return (
        <ellipse
          cx={cx}
          cy={cy}
          rx={rx}
          ry={ry}
          fill={activeColor}
          fillOpacity={0.12}
          stroke={activeColor}
          strokeWidth={1.6}
          strokeDasharray="5 4"
          pointerEvents="none"
        />
      );
    }

    return null;
  };

  return (
    <div className="mt-4 mb-4 space-y-2.5">
      {/* Row 1: Series Style, Indicators & Zoom Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[var(--border-soft)] bg-[var(--surface-elevated)]/70 px-3 py-2">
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

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              chartApiRef.current?.timeScale().fitContent();
              bumpViewport();
            }}
            title="Reset zoom and fit all candles"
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

      {/* Row 2: Trade-Planning & Drawing Studio Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[var(--border-soft)] bg-[var(--surface-elevated)]/55 px-3 py-2">
        <div
          className="flex flex-wrap items-center gap-1"
          role="toolbar"
          aria-label="Chart drawing and trade planning tools"
        >
          {TOOL_ITEMS.map((item) => {
            const Icon = item.icon;
            const isOn = activeTool === item.id;
            const isLong = item.id === "long";
            const isShort = item.id === "short";
            return (
              <button
                key={item.id}
                type="button"
                title={item.hint}
                aria-pressed={isOn}
                onClick={() => {
                  setActiveTool(item.id);
                  setDraft(null);
                }}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold border cursor-pointer transition-colors ${
                  isOn
                    ? isLong
                      ? "border-emerald-500/60 bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                      : isShort
                        ? "border-rose-500/60 bg-rose-500/20 text-rose-700 dark:text-rose-300"
                        : "border-[var(--ink)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted-dark)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Context Options (Dot Type / Shape Color) + Visibility / Undo / Clear */}
        <div className="flex flex-wrap items-center gap-1.5">
          {activeTool === "dot" && (
            <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5">
              {DOT_PRESETS.map((preset) => {
                const on = activeDotKind === preset.kind;
                return (
                  <button
                    key={preset.kind}
                    type="button"
                    onClick={() => {
                      setActiveDotKind(preset.kind);
                      setActiveColor(preset.color);
                    }}
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold border-0 cursor-pointer transition-colors ${
                      on
                        ? "bg-[var(--surface-elevated)] text-[var(--ink)]"
                        : "bg-transparent text-[var(--muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: preset.color }}
                    />
                    {preset.shortLabel}
                  </button>
                );
              })}
            </div>
          )}

          {(activeTool === "trendline" ||
            activeTool === "hline" ||
            activeTool === "rect" ||
            activeTool === "circle") && (
            <div
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-1"
              aria-label="Drawing color"
            >
              {DRAWING_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  title={c.label}
                  aria-label={c.label}
                  onClick={() => setActiveColor(c.hex)}
                  className="h-3.5 w-3.5 rounded-full border-0 cursor-pointer transition-transform"
                  style={{
                    backgroundColor: c.hex,
                    transform: activeColor === c.hex ? "scale(1.25)" : "scale(1)",
                    boxShadow:
                      activeColor === c.hex
                        ? `0 0 0 2px ${isDark ? "#0d0d0f" : "#ffffff"}, 0 0 0 3.5px ${c.hex}`
                        : "none",
                  }}
                />
              ))}
            </div>
          )}

          {drawings.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setShowDrawings((v) => !v)}
                title={showDrawings ? "Hide drawings" : "Show drawings"}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
              >
                {showDrawings ? (
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span className="font-mono-num">{drawings.length}</span>
              </button>
              <button
                type="button"
                onClick={handleUndo}
                disabled={historyStack.length === 0}
                title="Undo last drawing change (Ctrl+Z)"
                aria-label="Undo last drawing change"
                className="inline-flex items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] p-1.5 text-[var(--ink)] hover:bg-[var(--surface-hover)] disabled:opacity-40 cursor-pointer"
              >
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                title="Clear all drawings on this coin"
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[var(--neg)] hover:bg-[var(--surface-hover)] cursor-pointer"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                Clear
              </button>
            </>
          )}
        </div>
      </div>

      {/* Interactive TradingView Canvas + Lockstep SVG Drawing Layer */}
      <div className="relative rounded-[16px] border border-[var(--border)] overflow-hidden bg-[var(--bg)]">
        {/* Live OHLCV Legend Overlay */}
        {activeBar && (
          <div className="pointer-events-none absolute top-2.5 left-3 right-16 z-20 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono-num">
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

        {/* Active Drawing Tool Pill Banner when Armed */}
        {activeTool !== "cursor" && activeToolMeta && (
          <div className="pointer-events-none absolute bottom-8 left-3 z-20 inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)]/92 px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] shadow-sm backdrop-blur-sm">
            <span
              className="h-2 w-2 rounded-full"
              style={{
                backgroundColor:
                  activeTool === "long"
                    ? "#10b981"
                    : activeTool === "short"
                      ? "#f43f5e"
                      : activeColor,
              }}
            />
            <span>{activeToolMeta.hint}</span>
          </div>
        )}

        {/* TradingView Lightweight Charts Host */}
        <div
          ref={containerRef}
          className="w-full"
          style={{ height: expanded ? 500 : 370 }}
          onClick={() => {
            if (activeTool === "cursor" && selectedId && !draggingHandle) {
              setSelectedId(null);
            }
          }}
        />

        {/* SVG Drawing & Trade-Planning Overlay (Clipped Exactly to Plot Pane) */}
        {plotW > 0 && plotH > 0 && (
          <svg
            ref={overlayRef}
            width={plotW}
            height={plotH}
            viewBox={`0 0 ${plotW} ${plotH}`}
            className={`absolute top-0 left-0 z-10 select-none ${
              activeTool === "cursor"
                ? "pointer-events-none"
                : "pointer-events-auto cursor-crosshair"
            }`}
            style={{ touchAction: activeTool === "cursor" ? "auto" : "none" }}
            onPointerDown={handleOverlayPointerDown}
            onPointerMove={handleOverlayPointerMove}
            onPointerUp={handleOverlayPointerUp}
          >
            {showDrawings && drawings.map(renderDrawing)}
            {renderDraft()}
          </svg>
        )}
      </div>

      {/* Selected Drawing / Trade Setup Inspector Bar */}
      {selectedDrawing && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--border)] bg-[var(--surface-elevated)]/80 px-3 py-2 text-[12px]">
          {!("color" in selectedDrawing) ? (
            (() => {
              const m = computeTradeMetrics(selectedDrawing);
              return (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-num">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold uppercase ${
                      selectedDrawing.type === "long"
                        ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                        : "bg-rose-500/20 text-rose-700 dark:text-rose-300"
                    }`}
                  >
                    {selectedDrawing.type} Plan
                  </span>
                  <span className="text-[var(--muted)]">
                    Entry{" "}
                    <strong className="text-[var(--ink)]">
                      {formatPriceBadge(selectedDrawing.entryPrice)}
                    </strong>
                  </span>
                  <span className="text-[var(--muted)]">
                    Target{" "}
                    <strong className="text-[var(--pos)]">
                      {formatPriceBadge(selectedDrawing.targetPrice)} (
                      {m.rewardPct >= 0 ? "+" : ""}
                      {m.rewardPct.toFixed(1)}%)
                    </strong>
                  </span>
                  <span className="text-[var(--muted)]">
                    Stop{" "}
                    <strong className="text-[var(--neg)]">
                      {formatPriceBadge(selectedDrawing.stopPrice)} (-
                      {Math.abs(m.riskPct).toFixed(1)}%)
                    </strong>
                  </span>
                  <span className="text-[var(--muted)]">
                    R:R{" "}
                    <strong className="text-[var(--ink)]">
                      {m.riskReward !== null
                        ? `1 : ${m.riskReward.toFixed(2)}`
                        : "Invalid"}
                    </strong>
                  </span>
                </div>
              );
            })()
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: selectedDrawing.color }}
              />
              <input
                type="text"
                value={selectedDrawing.label}
                maxLength={28}
                aria-label="Drawing note label"
                placeholder="Add short note..."
                onChange={(e) => {
                  const val = e.target.value;
                  updateSelectedDrawing((d) => ({ ...d, label: val }));
                }}
                className="w-36 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11.5px] text-[var(--ink)] outline-none focus:border-[var(--ink)]/50"
              />
              <div className="inline-flex items-center gap-1">
                {DRAWING_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    title={c.label}
                    onClick={() =>
                      updateSelectedDrawing((d) =>
                        "color" in d ? { ...d, color: c.hex } : d
                      )
                    }
                    className="h-3.5 w-3.5 rounded-full border-0 cursor-pointer"
                    style={{
                      backgroundColor: c.hex,
                      opacity: selectedDrawing.color === c.hex ? 1 : 0.45,
                    }}
                  />
                ))}
              </div>
              {selectedDrawing.type === "dot" && (
                <span className="font-mono-num text-[11.5px] text-[var(--muted)]">
                  {formatPriceBadge(selectedDrawing.anchor.price)}
                </span>
              )}
              {selectedDrawing.type === "hline" && (
                <span className="font-mono-num text-[11.5px] text-[var(--muted)]">
                  {formatPriceBadge(selectedDrawing.price)}
                </span>
              )}
            </div>
          )}

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleDeleteSelected}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--neg)] hover:bg-[var(--surface-hover)] cursor-pointer"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
              Remove
            </button>
          </div>
        </div>
      )}

      {/* Bottom Trader Telemetry */}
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
        <span>
          Scroll to zoom · Drag to pan · Drawings auto-save per coin · Drag dots
          or Long/Short handles in Pan mode
        </span>
        <span className="font-mono-num">
          TradingView Lightweight Charts ·{" "}
          {hasRealOhlcv ? "Live CMC OHLCV" : "CMC Historical"}
        </span>
      </p>
    </div>
  );
}
