"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Award,
  FastForward,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { MagicCard } from "@/components/ui/magic-card";
import { ListenButton } from "@/components/voice/listen-button";
import { splitCryptoMoney } from "@/components/charts/elastic-curve";
import {
  computeCoinRealityBrief,
  extractClosingSeries,
  selectPracticeScenario,
  summarizePracticeRun,
  type PracticeTradeAction,
} from "@/src/modules/assets/practice-reality";
import type {
  AssetIdentity,
  AssetQuote,
  FearAndGreedSnapshot,
  HistoricalQuotePoint,
} from "@/src/shared/types";

type ScenarioId = "90d" | "1y" | "crash";
type StakeOption = 100 | 500 | 1000;
type SpeedOption = 1 | 2 | 4;

const PRACTICE_COUNT_KEY = "avt:practice-runs-completed:v1";

function formatShortDate(iso: string | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "2-digit",
  });
}

export function CoinPracticeRealitySection({
  asset,
  quote,
  historyPoints,
  fearAndGreed,
  openTrigger = 0,
}: {
  asset: AssetIdentity;
  quote: AssetQuote;
  historyPoints: HistoricalQuotePoint[];
  fearAndGreed?: FearAndGreedSnapshot | null;
  openTrigger?: number;
}) {
  const brief = useMemo(
    () =>
      computeCoinRealityBrief({
        asset,
        quote,
        historyPoints,
        fearAndGreed,
      }),
    [asset, quote, historyPoints, fearAndGreed]
  );

  const fullSeries = useMemo(
    () => extractClosingSeries(historyPoints),
    [historyPoints]
  );

  const [simOpen, setSimOpen] = useState(false);
  const [scenario, setScenario] = useState<ScenarioId>("90d");
  const [stakeUsd, setStakeUsd] = useState<StakeOption>(100);
  const [speed, setSpeed] = useState<SpeedOption>(2);
  const [running, setRunning] = useState(false);
  const [dayIdx, setDayIdx] = useState(0);
  const [holding, setHolding] = useState(true);
  const [coinUnits, setCoinUnits] = useState(0);
  const [cashUsd, setCashUsd] = useState(0);
  const [actions, setActions] = useState<PracticeTradeAction[]>([]);
  const [worstDipPct, setWorstDipPct] = useState(0);
  const [peakPortfolio, setPeakPortfolio] = useState(100);
  const [completedRuns, setCompletedRuns] = useState(0);
  const [recordedThisRun, setRecordedThisRun] = useState(false);

  const scenarioSeries = useMemo(
    () => selectPracticeScenario(fullSeries, scenario),
    [fullSeries, scenario]
  );

  const maxIdx = Math.max(0, scenarioSeries.length - 1);
  const startPoint = scenarioSeries[0];
  const currentPoint = scenarioSeries[Math.min(dayIdx, maxIdx)] ?? startPoint;
  const isFinished = maxIdx > 0 && dayIdx >= maxIdx;

  // Load saved practice counter (no account needed)
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(PRACTICE_COUNT_KEY);
      if (raw) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed > 0) {
          setCompletedRuns(parsed);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Reset simulation state cleanly whenever coin, scenario, or stake changes
  const resetSimulation = (autoStart = false) => {
    const startP = scenarioSeries[0]?.price ?? 1;
    setDayIdx(0);
    setHolding(true);
    setCoinUnits(startP > 0 ? stakeUsd / startP : 0);
    setCashUsd(0);
    setActions([]);
    setWorstDipPct(0);
    setPeakPortfolio(stakeUsd);
    setRecordedThisRun(false);
    setRunning(autoStart && scenarioSeries.length >= 2);
  };

  useEffect(() => {
    resetSimulation(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asset.cmcId, scenario, stakeUsd, scenarioSeries.length]);

  // Open & auto-start when hero CTA is clicked
  useEffect(() => {
    if (openTrigger > 0) {
      setSimOpen(true);
      resetSimulation(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openTrigger]);

  // Day-by-day playback timer
  useEffect(() => {
    if (!running || isFinished || maxIdx <= 0) return;
    const msPerStep = speed === 4 ? 70 : speed === 2 ? 150 : 300;
    const timer = window.setInterval(() => {
      setDayIdx((prev) => {
        const next = prev + 1;
        if (next >= maxIdx) {
          setRunning(false);
          return maxIdx;
        }
        return next;
      });
    }, msPerStep);
    return () => window.clearInterval(timer);
  }, [running, isFinished, maxIdx, speed]);

  // Track peak portfolio and worst drawdown during the run
  const currentPrice = currentPoint?.price ?? 0;
  const startPrice = startPoint?.price ?? 0;
  const currentUserUsd = holding ? coinUnits * currentPrice : cashUsd;
  const currentHoldUsd =
    startPrice > 0 && currentPrice > 0
      ? stakeUsd * (currentPrice / startPrice)
      : stakeUsd;

  useEffect(() => {
    if (!simOpen || currentUserUsd <= 0) return;
    setPeakPortfolio((prevPeak) => {
      const nextPeak = Math.max(prevPeak, currentUserUsd);
      if (nextPeak > 0) {
        const dd = ((currentUserUsd - nextPeak) / nextPeak) * 100;
        setWorstDipPct((prevMin) => Math.min(prevMin, dd));
      }
      return nextPeak;
    });
  }, [simOpen, currentUserUsd]);

  // Record finished run locally
  useEffect(() => {
    if (isFinished && simOpen && !recordedThisRun && scenarioSeries.length >= 2) {
      setRecordedThisRun(true);
      setCompletedRuns((prev) => {
        const next = prev + 1;
        try {
          window.localStorage.setItem(PRACTICE_COUNT_KEY, String(next));
        } catch {
          // Ignore storage errors
        }
        return next;
      });
    }
  }, [isFinished, simOpen, recordedThisRun, scenarioSeries.length]);

  const handleTogglePosition = () => {
    if (!currentPoint || currentPrice <= 0 || isFinished) return;
    if (holding) {
      const lockedCash = coinUnits * currentPrice;
      setCashUsd(lockedCash);
      setCoinUnits(0);
      setHolding(false);
      setActions((prev) => [
        ...prev,
        {
          dayIndex: dayIdx,
          timestamp: currentPoint.timestamp,
          type: "SELL",
          price: currentPrice,
          portfolioUsd: lockedCash,
        },
      ]);
    } else {
      const boughtUnits = cashUsd / currentPrice;
      setCoinUnits(boughtUnits);
      setCashUsd(0);
      setHolding(true);
      setActions((prev) => [
        ...prev,
        {
          dayIndex: dayIdx,
          timestamp: currentPoint.timestamp,
          type: "BUY",
          price: currentPrice,
          portfolioUsd: boughtUnits * currentPrice,
        },
      ]);
    }
  };

  const summary = useMemo(() => {
    if (!isFinished || scenarioSeries.length < 2) return null;
    const endP = scenarioSeries[maxIdx]?.price ?? currentPrice;
    return summarizePracticeRun({
      coinName: asset.name,
      symbol: asset.symbol,
      stakeUsd,
      startPrice,
      endPrice: endP,
      finalUserUsd: currentUserUsd,
      worstDipPct,
      actions,
    });
  }, [
    isFinished,
    scenarioSeries,
    maxIdx,
    currentPrice,
    asset.name,
    asset.symbol,
    stakeUsd,
    startPrice,
    currentUserUsd,
    worstDipPct,
    actions,
  ]);

  // SVG mini-chart coordinates for live replay
  const simChart = useMemo(() => {
    const visible = scenarioSeries.slice(0, Math.max(1, dayIdx + 1));
    const allPrices = scenarioSeries.map((s) => s.price);
    const minP = Math.min(...allPrices, 1);
    const maxP = Math.max(...allPrices, minP + 0.0001);
    const spanP = maxP - minP || 1;
    const denomX = Math.max(1, scenarioSeries.length - 1);

    const toXY = (idx: number, price: number) => ({
      x: (idx / denomX) * 100,
      y: 36 - ((price - minP) / spanP) * 32,
    });

    const pts = visible.map((p, i) => toXY(i, p.price));
    const pathD =
      pts.length > 0
        ? pts
            .map((pt, i) =>
              `${i === 0 ? "M" : "L"}${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`
            )
            .join(" ")
        : "";
    const lastPt = pts[pts.length - 1] ?? { x: 0, y: 20 };

    return { pathD, lastPt, toXY };
  }, [scenarioSeries, dayIdx]);

  const userReturnPct =
    stakeUsd > 0 ? ((currentUserUsd - stakeUsd) / stakeUsd) * 100 : 0;
  const riskBarColor =
    brief.riskSegments <= 2
      ? "bg-emerald-500"
      : brief.riskSegments === 3
        ? "bg-[var(--ink)]"
        : brief.riskSegments === 4
          ? "bg-amber-500"
          : "bg-rose-500";

  return (
    <section id="practice-simulator" className="space-y-4">
      <MagicCard className="rounded-[24px]">
        <div className="p-5 sm:p-6 space-y-6">
          {/* Top Practice CTA Strip */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[var(--border-soft)]">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[var(--ink)] m-0">
                  How {asset.name} Actually Moves
                </h2>
                {completedRuns > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-0.5 font-mono-num text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <Award className="h-3 w-3" aria-hidden="true" />
                    {completedRuns} practice run{completedRuns === 1 ? "" : "s"}
                  </span>
                )}
              </div>
              <p className="text-[13px] text-[var(--muted)] m-0">
                Real numbers in plain dollars, plus a pretend-money simulator
                with no account needed.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (!simOpen) {
                    setSimOpen(true);
                    resetSimulation(true);
                  } else {
                    setSimOpen(false);
                    setRunning(false);
                  }
                }}
                disabled={fullSeries.length < 3}
                className="btn-3d-primary px-5 py-2.5 text-[13.5px] disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                {simOpen ? "Hide Practice Simulator" : "Practice with $100 first"}
              </button>
              {!simOpen && (
                <span className="text-[12px] text-[var(--muted)]">
                  Pretend money. No account needed.
                </span>
              )}
            </div>
          </div>

          {/* Interactive "$100 Practice First" Simulator Panel */}
          {simOpen && scenarioSeries.length >= 2 && (
            <div className="rounded-[20px] border border-[var(--border)] bg-[var(--surface-elevated)]/75 p-4 sm:p-5 space-y-4">
              {/* Simulator Controls Row */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--surface)] p-0.5">
                    {([100, 500, 1000] as const).map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setStakeUsd(amt)}
                        className={`rounded-full px-2.5 py-0.5 font-mono-num text-[11.5px] font-semibold border-0 cursor-pointer transition-colors ${
                          stakeUsd === amt
                            ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)]"
                            : "bg-transparent text-[var(--muted)] hover:text-[var(--ink)]"
                        }`}
                      >
                        ${amt}
                      </button>
                    ))}
                  </div>

                  <div className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--surface)] p-0.5">
                    {(
                      [
                        { id: "90d", label: "Last 90D" },
                        { id: "1y", label: "Last 1Y" },
                        { id: "crash", label: "Worst Drop" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setScenario(opt.id)}
                        className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold border-0 cursor-pointer transition-colors ${
                          scenario === opt.id
                            ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)]"
                            : "bg-transparent text-[var(--muted)] hover:text-[var(--ink)]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setSpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : 1))
                    }
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-mono-num text-[11px] font-semibold text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
                    title="Change replay speed"
                  >
                    <FastForward className="h-3 w-3" aria-hidden="true" />
                    {speed}x
                  </button>
                  <button
                    type="button"
                    onClick={() => resetSimulation(true)}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Restart
                  </button>
                </div>
              </div>

              {/* Live Balance & Price Readout */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-[14px] border border-[var(--border-soft)] bg-[var(--surface)] p-3">
                  <span className="block text-[11px] text-[var(--muted)]">
                    Your Pretend Balance
                  </span>
                  <span className="font-mono-num text-[20px] font-bold text-[var(--ink)]">
                    ${currentUserUsd.toFixed(2)}
                  </span>
                  <span
                    className="block font-mono-num text-[11.5px] font-semibold"
                    style={{
                      color: userReturnPct >= 0 ? "var(--pos)" : "var(--neg)",
                    }}
                  >
                    {userReturnPct >= 0 ? "+" : ""}
                    {userReturnPct.toFixed(1)}%
                  </span>
                </div>

                <div className="rounded-[14px] border border-[var(--border-soft)] bg-[var(--surface)] p-3">
                  <span className="block text-[11px] text-[var(--muted)]">
                    {asset.symbol} Price (Day {dayIdx + 1}/{scenarioSeries.length})
                  </span>
                  <span className="font-mono-num text-[17px] font-semibold text-[var(--ink)]">
                    ${splitCryptoMoney(currentPrice).join("")}
                  </span>
                  <span className="block text-[11px] text-[var(--muted)]">
                    {formatShortDate(currentPoint?.timestamp)}
                  </span>
                </div>

                <div className="rounded-[14px] border border-[var(--border-soft)] bg-[var(--surface)] p-3">
                  <span className="block text-[11px] text-[var(--muted)]">
                    If You Just Held
                  </span>
                  <span className="font-mono-num text-[17px] font-semibold text-[var(--ink)]">
                    ${currentHoldUsd.toFixed(2)}
                  </span>
                  <span className="block text-[11px] text-[var(--muted)]">
                    Benchmark
                  </span>
                </div>

                <div className="rounded-[14px] border border-[var(--border-soft)] bg-[var(--surface)] p-3">
                  <span className="block text-[11px] text-[var(--muted)]">
                    Position Status
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-semibold text-[14px] ${
                      holding ? "text-[var(--pos)]" : "text-amber-500"
                    }`}
                  >
                    {holding ? `Holding ${asset.symbol}` : "In Pretend Cash"}
                  </span>
                  <span className="block text-[11px] text-[var(--muted)] font-mono-num">
                    Worst dip: {worstDipPct.toFixed(1)}%
                  </span>
                </div>
              </div>

              {/* Animated Real-History SVG Curve */}
              <div className="rounded-[16px] border border-[var(--border)] bg-[var(--bg)] p-3">
                <svg
                  viewBox="0 0 100 40"
                  preserveAspectRatio="none"
                  className="w-full h-36 overflow-visible"
                  aria-label="Practice simulation historical price replay"
                >
                  <path
                    d={simChart.pathD}
                    fill="none"
                    stroke={userReturnPct >= 0 ? "var(--pos)" : "var(--neg)"}
                    strokeWidth="1.6"
                    vectorEffect="non-scaling-stroke"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {actions.map((act, idx) => {
                    const pt = simChart.toXY(act.dayIndex, act.price);
                    return (
                      <circle
                        key={`${act.dayIndex}-${idx}`}
                        cx={pt.x}
                        cy={pt.y}
                        r="1.7"
                        fill={act.type === "SELL" ? "#f59e0b" : "#10b981"}
                      />
                    );
                  })}
                  <circle
                    cx={simChart.lastPt.x}
                    cy={simChart.lastPt.y}
                    r="2"
                    fill={holding ? "var(--ink)" : "#f59e0b"}
                  />
                </svg>
                <div className="mt-2 h-1.5 w-full rounded-full bg-[var(--border)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--ink)] transition-all duration-100"
                    style={{
                      width: `${maxIdx > 0 ? Math.min(100, (dayIdx / maxIdx) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>

              {/* Action Controls: Play/Pause + Sell / Buy Back */}
              {!isFinished ? (
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRunning((r) => !r)}
                    className="btn-3d-secondary px-4 py-2 text-[13px]"
                  >
                    {running ? (
                      <>
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        Pause Replay
                      </>
                    ) : (
                      <>
                        <Play
                          className="h-3.5 w-3.5 fill-current"
                          aria-hidden="true"
                        />
                        {dayIdx === 0 ? "Start Replay" : "Resume Replay"}
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleTogglePosition}
                    className={`rounded-full px-5 py-2.5 text-[13.5px] font-semibold border cursor-pointer transition-transform active:scale-95 ${
                      holding
                        ? "border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25"
                        : "border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25"
                    }`}
                  >
                    {holding
                      ? `Sell ${asset.symbol} to Pretend Cash ($${currentUserUsd.toFixed(2)})`
                      : `Buy Back ${asset.symbol} with $${cashUsd.toFixed(2)}`}
                  </button>
                </div>
              ) : summary ? (
                /* End-of-Run Practice Scorecard + VERA Voice Recap */
                <div className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald-600 dark:text-emerald-400">
                        <Award className="h-3.5 w-3.5" aria-hidden="true" />
                        Practice Complete
                      </span>
                      <h3 className="font-display text-[18px] font-semibold text-[var(--ink)] m-0">
                        {summary.nerveHeadline}
                      </h3>
                      <p className="text-[13px] text-[var(--muted-dark)] m-0">
                        {summary.nerveTakeaway}
                      </p>
                    </div>
                    <ListenButton
                      text={summary.veraRecapScript}
                      label="Hear VERA Recap"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => resetSimulation(true)}
                      className="btn-3d-primary px-4 py-2 text-[12.5px]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Try Again
                    </button>
                    {scenario !== "crash" && (
                      <button
                        type="button"
                        onClick={() => {
                          setScenario("crash");
                        }}
                        className="btn-3d-secondary px-4 py-2 text-[12.5px]"
                      >
                        Test Yourself in the Worst Crash
                      </button>
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* Plain-English Risk-in-Dollars 5-Segment Bar */}
          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2 flex-wrap">
              <h3 className="font-display text-[18px] font-semibold text-[var(--ink)] m-0">
                Risk: {brief.riskLabel}
              </h3>
              <span className="font-mono-num text-[12px] text-[var(--muted)]">
                ~${brief.dailyDollarMoveOn100.toFixed(2)}/day on $100
              </span>
            </div>

            <div
              className="grid grid-cols-5 gap-1.5"
              role="meter"
              aria-label={`Risk level ${brief.riskLabel} (${brief.riskSegments} of 5)`}
              aria-valuemin={1}
              aria-valuemax={5}
              aria-valuenow={brief.riskSegments}
            >
              {[1, 2, 3, 4, 5].map((seg) => (
                <span
                  key={seg}
                  className={`h-2 rounded-full transition-colors ${
                    seg <= brief.riskSegments
                      ? riskBarColor
                      : "bg-[var(--border)]/70"
                  }`}
                />
              ))}
            </div>

            <p className="text-[14px] text-[var(--ink)] m-0 leading-relaxed">
              On an ordinary day, {asset.symbol} moves about{" "}
              <strong className="font-mono-num">
                {brief.avgDailyMovePct.toFixed(1)}%
              </strong>{" "}
              up or down. On $100, that is about{" "}
              <strong className="font-mono-num">
                ${brief.dailyDollarMoveOn100.toFixed(2)} a day
              </strong>
              .
            </p>
            <p className="text-[11.5px] text-[var(--muted)] m-0">
              Measured from daily closing moves over the last{" "}
              {brief.dailyMoveSampleDays} days on CoinMarketCap.
            </p>
          </div>

          {/* Three Plain-English Reality Cards: Size, Market Mood, Crash History */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-[var(--border-soft)]">
            {/* Size */}
            <div className="rounded-[16px] border border-[var(--border-soft)] bg-[var(--surface-elevated)]/45 p-4 space-y-1.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--muted)]">
                <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                Size
              </span>
              <h4 className="font-display text-[17px] font-semibold text-[var(--ink)] m-0">
                {brief.sizeLabel}
              </h4>
              <p className="text-[13px] leading-relaxed text-[var(--muted-dark)] m-0">
                {brief.sizeSentence}
              </p>
            </div>

            {/* Market Mood */}
            <div className="rounded-[16px] border border-[var(--border-soft)] bg-[var(--surface-elevated)]/45 p-4 space-y-1.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--muted)]">
                {brief.moodValue !== null && brief.moodValue >= 55 ? (
                  <TrendingUp className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                ) : (
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                )}
                Market Mood
              </span>
              <h4 className="font-display text-[17px] font-semibold text-[var(--ink)] m-0">
                {brief.moodLabel ?? "Checking Mood"}
              </h4>
              <p className="text-[13px] leading-relaxed text-[var(--muted-dark)] m-0">
                {brief.moodSentence ??
                  "Live CoinMarketCap Fear & Greed reading updates continuously across the crypto market."}
              </p>
            </div>

            {/* Crash History */}
            <div className="rounded-[16px] border border-[var(--border-soft)] bg-[var(--surface-elevated)]/45 p-4 space-y-1.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--muted)]">
                <TrendingDown className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
                Drop History
              </span>
              <h4 className="font-display text-[16px] font-semibold text-[var(--ink)] m-0 leading-snug">
                {brief.crashHeadline}
              </h4>
              <p className="text-[12.5px] leading-relaxed text-[var(--muted-dark)] m-0">
                {brief.crashSubtitle}
              </p>
            </div>
          </div>
        </div>
      </MagicCard>
    </section>
  );
}
