export type DrawingTool =
  | "cursor"
  | "dot"
  | "trendline"
  | "hline"
  | "rect"
  | "circle"
  | "long"
  | "short";

export type DotKind = "entry" | "target" | "stop" | "note";

export interface DrawingAnchor {
  time: number; // UTC seconds (matches lightweight-charts UTCTimestamp)
  price: number; // USD price
}

export interface DotDrawing {
  id: string;
  type: "dot";
  anchor: DrawingAnchor;
  color: string;
  kind: DotKind;
  label: string;
}

export interface HLineDrawing {
  id: string;
  type: "hline";
  price: number;
  color: string;
  label: string;
}

export interface TrendlineDrawing {
  id: string;
  type: "trendline";
  start: DrawingAnchor;
  end: DrawingAnchor;
  color: string;
  label: string;
}

export interface RectDrawing {
  id: string;
  type: "rect";
  start: DrawingAnchor;
  end: DrawingAnchor;
  color: string;
  label: string;
}

export interface CircleDrawing {
  id: string;
  type: "circle";
  start: DrawingAnchor;
  end: DrawingAnchor;
  color: string;
  label: string;
}

export interface TradeSetupDrawing {
  id: string;
  type: "long" | "short";
  startTime: number;
  endTime: number;
  entryPrice: number;
  targetPrice: number;
  stopPrice: number;
  label: string;
}

export type ChartDrawing =
  | DotDrawing
  | HLineDrawing
  | TrendlineDrawing
  | RectDrawing
  | CircleDrawing
  | TradeSetupDrawing;

export const DRAWING_COLORS = [
  { id: "emerald", hex: "#10b981", label: "Buy / Green" },
  { id: "sky", hex: "#38bdf8", label: "Target / Blue" },
  { id: "rose", hex: "#f43f5e", label: "Stop / Red" },
  { id: "amber", hex: "#f59e0b", label: "Watch / Gold" },
  { id: "violet", hex: "#a78bfa", label: "Zone / Purple" },
] as const;

export const DOT_PRESETS: ReadonlyArray<{
  kind: DotKind;
  label: string;
  shortLabel: string;
  color: string;
}> = [
  { kind: "entry", label: "Buy / Entry", shortLabel: "Entry", color: "#10b981" },
  { kind: "target", label: "Take Profit", shortLabel: "Target", color: "#38bdf8" },
  { kind: "stop", label: "Stop Loss", shortLabel: "Stop", color: "#f43f5e" },
  { kind: "note", label: "Watch Point", shortLabel: "Watch", color: "#f59e0b" },
];

export interface TradeMetrics {
  rewardDollar: number;
  riskDollar: number;
  rewardPct: number;
  riskPct: number;
  riskReward: number | null;
  isValid: boolean;
}

export function computeTradeMetrics(
  setup: Pick<
    TradeSetupDrawing,
    "type" | "entryPrice" | "targetPrice" | "stopPrice"
  >
): TradeMetrics {
  const { type, entryPrice, targetPrice, stopPrice } = setup;
  if (!Number.isFinite(entryPrice) || entryPrice <= 0) {
    return {
      rewardDollar: 0,
      riskDollar: 0,
      rewardPct: 0,
      riskPct: 0,
      riskReward: null,
      isValid: false,
    };
  }

  const rewardDollar =
    type === "long" ? targetPrice - entryPrice : entryPrice - targetPrice;
  const riskDollar =
    type === "long" ? entryPrice - stopPrice : stopPrice - entryPrice;

  const rewardPct = (rewardDollar / entryPrice) * 100;
  const riskPct = (riskDollar / entryPrice) * 100;
  const isValid = rewardDollar > 0 && riskDollar > 0;
  const riskReward = isValid ? rewardDollar / riskDollar : null;

  return {
    rewardDollar,
    riskDollar,
    rewardPct,
    riskPct,
    riskReward,
    isValid,
  };
}

export function computeMoveMetrics(
  startPrice: number,
  endPrice: number
): { deltaDollar: number; deltaPct: number } {
  const deltaDollar = endPrice - startPrice;
  const deltaPct =
    startPrice > 0 ? ((endPrice - startPrice) / startPrice) * 100 : 0;
  return { deltaDollar, deltaPct };
}

export function computeZoneRange(
  priceA: number,
  priceB: number
): { high: number; low: number; rangePct: number } {
  const high = Math.max(priceA, priceB);
  const low = Math.min(priceA, priceB);
  const rangePct = low > 0 ? ((high - low) / low) * 100 : 0;
  return { high, low, rangePct };
}

export function estimateBarStepSeconds(times: readonly number[]): number {
  if (times.length < 2) return 86_400;
  const deltas: number[] = [];
  for (let i = 1; i < times.length; i++) {
    const prev = times[i - 1];
    const curr = times[i];
    if (prev !== undefined && curr !== undefined && curr > prev) {
      deltas.push(curr - prev);
    }
  }
  if (deltas.length === 0) return 86_400;
  deltas.sort((a, b) => a - b);
  return deltas[Math.floor(deltas.length / 2)] ?? 86_400;
}

export function timeToLogicalIndex(
  timeSec: number,
  times: readonly number[],
  stepSec: number
): number {
  const n = times.length;
  if (n === 0) return 0;
  const safeStep = stepSec > 0 ? stepSec : 86_400;
  const first = times[0] ?? 0;
  const last = times[n - 1] ?? first;

  if (n === 1 || timeSec <= first) {
    return (timeSec - first) / safeStep;
  }
  if (timeSec >= last) {
    return n - 1 + (timeSec - last) / safeStep;
  }

  let lo = 0;
  let hi = n - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    const midTime = times[mid] ?? first;
    if (midTime <= timeSec) lo = mid;
    else hi = mid;
  }

  const t0 = times[lo] ?? first;
  const t1 = times[hi] ?? last;
  if (t1 <= t0) return lo;
  return lo + (timeSec - t0) / (t1 - t0);
}

export function logicalIndexToTime(
  logical: number,
  times: readonly number[],
  stepSec: number
): number {
  const n = times.length;
  if (n === 0) return 0;
  const safeStep = stepSec > 0 ? stepSec : 86_400;
  const first = times[0] ?? 0;
  const last = times[n - 1] ?? first;

  if (n === 1 || logical <= 0) {
    return first + logical * safeStep;
  }
  if (logical >= n - 1) {
    return last + (logical - (n - 1)) * safeStep;
  }

  const lo = Math.floor(logical);
  const hi = Math.min(n - 1, lo + 1);
  const frac = logical - lo;
  const t0 = times[lo] ?? first;
  const t1 = times[hi] ?? last;
  return t0 + (t1 - t0) * frac;
}

export function buildDefaultTradeSetup(params: {
  id: string;
  type: "long" | "short";
  entryAnchor: DrawingAnchor;
  spanSeconds: number;
  priceRangeHint?: number;
}): TradeSetupDrawing {
  const { id, type, entryAnchor, spanSeconds, priceRangeHint } = params;
  const entry = Math.max(0.00000001, entryAnchor.price);
  const rawStep =
    priceRangeHint && priceRangeHint > 0
      ? Math.min(priceRangeHint * 0.14, entry * 0.12)
      : entry * 0.05;
  const riskDist = Math.max(entry * 0.015, rawStep * 0.5);
  const rewardDist = riskDist * 2;

  const targetPrice =
    type === "long" ? entry + rewardDist : Math.max(entry * 0.05, entry - rewardDist);
  const stopPrice =
    type === "long" ? Math.max(entry * 0.05, entry - riskDist) : entry + riskDist;

  return {
    id,
    type,
    startTime: entryAnchor.time,
    endTime: entryAnchor.time + Math.max(86_400, spanSeconds),
    entryPrice: entry,
    targetPrice,
    stopPrice,
    label: type === "long" ? "Long Setup" : "Short Setup",
  };
}

export function createDrawingId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function drawingsStorageKey(
  cmcId: number | undefined,
  symbol: string,
  ownerScope = "guest"
): string {
  const safeOwner = ownerScope.trim().toLowerCase() || "guest";
  return `avt:trader-drawings:v2:${safeOwner}:${cmcId ?? symbol.toUpperCase()}`;
}

function isValidAnchor(val: unknown): val is DrawingAnchor {
  if (!val || typeof val !== "object") return false;
  const obj = val as Record<string, unknown>;
  return (
    typeof obj.time === "number" &&
    Number.isFinite(obj.time) &&
    typeof obj.price === "number" &&
    Number.isFinite(obj.price) &&
    obj.price > 0
  );
}

function isValidDrawing(val: unknown): val is ChartDrawing {
  if (!val || typeof val !== "object") return false;
  const obj = val as Record<string, unknown>;
  if (typeof obj.id !== "string" || typeof obj.type !== "string") return false;

  switch (obj.type) {
    case "dot":
      return (
        isValidAnchor(obj.anchor) &&
        typeof obj.color === "string" &&
        typeof obj.kind === "string" &&
        typeof obj.label === "string"
      );
    case "hline":
      return (
        typeof obj.price === "number" &&
        Number.isFinite(obj.price) &&
        obj.price > 0 &&
        typeof obj.color === "string" &&
        typeof obj.label === "string"
      );
    case "trendline":
    case "rect":
    case "circle":
      return (
        isValidAnchor(obj.start) &&
        isValidAnchor(obj.end) &&
        typeof obj.color === "string" &&
        typeof obj.label === "string"
      );
    case "long":
    case "short":
      return (
        typeof obj.startTime === "number" &&
        Number.isFinite(obj.startTime) &&
        typeof obj.endTime === "number" &&
        Number.isFinite(obj.endTime) &&
        typeof obj.entryPrice === "number" &&
        Number.isFinite(obj.entryPrice) &&
        obj.entryPrice > 0 &&
        typeof obj.targetPrice === "number" &&
        Number.isFinite(obj.targetPrice) &&
        obj.targetPrice > 0 &&
        typeof obj.stopPrice === "number" &&
        Number.isFinite(obj.stopPrice) &&
        obj.stopPrice > 0 &&
        typeof obj.label === "string"
      );
    default:
      return false;
  }
}

export function loadSavedDrawings(storageKey: string): ChartDrawing[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidDrawing).slice(0, 120);
  } catch {
    return [];
  }
}

export function saveDrawings(
  storageKey: string,
  drawings: readonly ChartDrawing[]
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      storageKey,
      JSON.stringify(drawings.slice(0, 120))
    );
  } catch {
    // Ignore storage quota or private mode failures
  }
}
