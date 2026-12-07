"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Layers,
  Radar,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import SplitText from "@/components/SplitText";
import {
  formatIsoShort,
  formatPct,
  formatUsdCompact,
} from "@/components/ui/format";
import { MagicCard } from "@/components/ui/magic-card";
import { DataModeBadge } from "@/components/ui/status-badges";
import { ThinkingLoader } from "@/components/ui/thinking-loader";
import { TokenLogo } from "@/components/ui/token-logo";
import type {
  SectorRegime,
  VeraAssetSignal,
  VeraIntelligenceSnapshot,
  VeraSectorScore,
} from "@/src/modules/vera/engine";

type SignalTab =
  | "opportunities"
  | "accumulation"
  | "outperformers"
  | "abnormal"
  | "weakening";

const VERA_QUESTIONS: Array<{
  label: string;
  question: string;
  targetTab: SignalTab;
}> = [
  {
    label: "Unusual accumulation-like behaviour?",
    question:
      "Which coins are showing unusual accumulation-like market behaviour right now according to VERA?",
    targetTab: "accumulation",
  },
  {
    label: "Which sectors are gaining capital?",
    question:
      "Which crypto sectors are gaining broad-based capital right now versus single-coin pumps?",
    targetTab: "opportunities",
  },
  {
    label: "Coins outperforming their sector?",
    question:
      "Which coins are outperforming their sector and BTC with the strongest spread?",
    targetTab: "outperformers",
  },
  {
    label: "Rising volume, muted price?",
    question:
      "Which assets have rising trading volume without significant price appreciation yet?",
    targetTab: "accumulation",
  },
  {
    label: "Abnormal MC & volume changes?",
    question:
      "Which coins are experiencing statistically abnormal market-cap and volume turnover?",
    targetTab: "abnormal",
  },
  {
    label: "Which narratives are gaining momentum?",
    question:
      "Which crypto narratives are gaining persistent multi-timeframe momentum according to VERA?",
    targetTab: "opportunities",
  },
  {
    label: "Weakening market conditions?",
    question:
      "Which crypto assets are showing weakening market conditions across 24h and 7d windows?",
    targetTab: "weakening",
  },
  {
    label: "Strongest supporting evidence?",
    question:
      "Which emerging crypto market opportunities have the strongest supporting evidence right now?",
    targetTab: "opportunities",
  },
];

const REGIME_STYLES: Record<
  SectorRegime,
  { label: string; badgeClass: string }
> = {
  BROAD_STRENGTH: {
    label: "Broad Strength",
    badgeClass:
      "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  },
  NARROW_LEADER: {
    label: "Single-Coin Pump",
    badgeClass:
      "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300",
  },
  ACCUMULATING: {
    label: "Accumulating",
    badgeClass:
      "border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300",
  },
  ROTATING: {
    label: "Rotating",
    badgeClass:
      "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--muted-dark)]",
  },
  WEAKENING: {
    label: "Weakening",
    badgeClass:
      "border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300",
  },
};

function FactorBar({
  label,
  weight,
  score,
}: {
  label: string;
  weight: string;
  score: number;
}) {
  const tone =
    score >= 65
      ? "bg-emerald-500"
      : score <= 38
        ? "bg-rose-500"
        : "bg-[var(--ink)]";
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[12px]">
        <span className="text-[var(--muted-dark)]">
          {label}{" "}
          <span className="font-mono-num text-[10.5px] text-[var(--muted)]">
            ({weight})
          </span>
        </span>
        <span className="font-mono-num font-semibold text-[var(--ink)]">
          {score.toFixed(1)}
        </span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-[var(--surface)] overflow-hidden border border-[var(--border-soft)]">
        <div
          className={`h-full rounded-full transition-all duration-300 ${tone}`}
          style={{ width: `${Math.min(100, Math.max(2, score))}%` }}
        />
      </div>
    </div>
  );
}

function SignalCard({ signal }: { signal: VeraAssetSignal }) {
  const isPos24 = (signal.percentChange24h ?? 0) >= 0;
  const isWeak = signal.signalType === "WEAKENING";

  return (
    <MagicCard className="rounded-[22px]">
      <div className="p-5 flex flex-col justify-between h-full space-y-4">
        <div className="space-y-3">
          {/* Header Row */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <TokenLogo cmcId={signal.cmcId} symbol={signal.symbol} size={32} />
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Link
                    href={`/assets/${signal.cmcId}`}
                    className="font-display text-[17px] font-semibold text-[var(--ink)] hover:underline"
                  >
                    {signal.name}
                  </Link>
                  <span className="font-mono-num text-[12px] text-[var(--muted)]">
                    {signal.symbol} #{signal.cmcId}
                  </span>
                </div>
                <p className="text-[12px] text-[var(--muted)] m-0 mt-0.5">
                  {signal.sectorName} · Price {formatUsdCompact(signal.priceUsd)} · MC{" "}
                  {formatUsdCompact(signal.marketCapUsd)}
                </p>
              </div>
            </div>

            <div className="flex flex-col items-end gap-1 shrink-0">
              <span
                className={`rounded-full border px-2.5 py-0.5 font-mono-num text-[11.5px] font-semibold ${
                  isWeak
                    ? "border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300"
                    : "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                }`}
              >
                {signal.evidenceScore}/100
              </span>
              <span
                className="font-mono-num text-[12px] font-semibold"
                style={{ color: isPos24 ? "var(--pos)" : "var(--neg)" }}
              >
                24h {formatPct(signal.percentChange24h)}
              </span>
            </div>
          </div>

          {/* Headline + Explanation */}
          <div className="rounded-[14px] border border-[var(--border)] bg-[var(--surface-elevated)]/70 p-3.5 space-y-1.5">
            <p className="text-[13.5px] font-semibold text-[var(--ink)] m-0">
              {signal.headline}
            </p>
            <p className="text-[13px] leading-relaxed text-[var(--muted-dark)] m-0">
              {signal.whyAttractingAttention}
            </p>
          </div>

          {/* Supporting Metrics Chips */}
          <div className="flex flex-wrap gap-1.5">
            {signal.supportingMetrics.map((m) => (
              <span
                key={m}
                className="rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-0.5 font-mono-num text-[11.5px] text-[var(--ink)]"
              >
                {m}
              </span>
            ))}
          </div>
        </div>

        {/* Footer Actions + Explicit Caveat */}
        <div className="space-y-2.5 pt-2 border-t border-[var(--border-soft)]">
          <p className="text-[11.5px] text-[var(--muted)] m-0">
            {signal.caveat}
          </p>
          <div className="flex items-center justify-between gap-2">
            <Link
              href={`/assets/${signal.cmcId}`}
              className="text-[12.5px] font-medium text-[var(--muted-dark)] hover:text-[var(--ink)]"
            >
              Inspect chart
            </Link>
            <Link
              href={`/research?q=${encodeURIComponent(
                `Explain why ${signal.name} (${signal.symbol}) is attracting attention right now using VERA sector intelligence and 30-day volume/return metrics.`
              )}`}
              className="btn-3d-primary px-3.5 py-1.5 text-[12px]"
            >
              Deep audit with AVT
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </MagicCard>
  );
}

export default function VeraPage() {
  const [selectedSectorId, setSelectedSectorId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<SignalTab>("opportunities");

  const veraQuery = useQuery<{
    success: boolean;
    data: VeraIntelligenceSnapshot;
  }>({
    queryKey: ["vera-intelligence"],
    queryFn: async () => {
      const res = await fetch("/api/vera/intelligence");
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(
          json.error?.message ?? "Failed to load VERA intelligence"
        );
      }
      return json;
    },
    staleTime: 60 * 1000,
  });

  const vera = veraQuery.data?.data;
  const activeSector: VeraSectorScore | null =
    vera?.sectors.find((s) => s.id === selectedSectorId) ??
    vera?.sectors[0] ??
    null;

  const activeSignals: VeraAssetSignal[] = (() => {
    if (!vera) return [];
    switch (activeTab) {
      case "opportunities":
        return vera.topOpportunities;
      case "accumulation":
        return vera.accumulationSignals;
      case "outperformers":
        return vera.sectorOutperformers;
      case "abnormal":
        return vera.abnormalMcVol;
      case "weakening":
        return vera.weakeningSignals;
    }
  })();

  return (
    <div className="pb-16">
      {/* VERA Identity Hero */}
      <header className="hero wrap">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative h-12 w-12 rounded-[16px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] inline-flex items-center justify-center">
              <span
                aria-hidden="true"
                className="avt-radar-ring pointer-events-none absolute inset-0 rounded-[16px] border border-[var(--ink)]/35"
              />
              <Radar className="h-5 w-5 relative z-10" aria-hidden="true" />
            </div>
            <ThinkingLoader
              phases={[
                "VERA scanning top 100",
                "Scoring 7 sector factors",
                "Tracking volume divergences",
              ]}
              interval={2600}
              loop
              size="sm"
            />
            {vera && <DataModeBadge mode={vera.dataMode} />}
          </div>

          <button
            type="button"
            onClick={() => veraQuery.refetch()}
            className="button !min-h-[36px] !py-1.5 !px-3.5 text-[13px]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh scan
          </button>
        </div>

        <div className="mt-5 space-y-1.5">
          <div className="flex items-baseline gap-3 flex-wrap">
            <SplitText
              text="VERA"
              tag="h1"
              trigger="load"
              effect="rise"
              delay={35}
              duration={0.75}
              textAlign="left"
              className="font-display text-[40px] sm:text-[52px] font-bold tracking-[-0.04em] leading-[1.05] text-[var(--ink)] m-0"
            />
            <span className="text-[13px] font-mono-num uppercase tracking-[0.16em] text-[var(--muted)]">
              Verity Engine for Regime &amp; Anomaly Analytics
            </span>
          </div>
          <p className="intro max-w-2xl">
            She continuously monitors the crypto market, scores sector capital
            rotation across 7 deterministic dimensions, separates broad-based
            sector strength from isolated coin pumps, and explains why an asset
            is attracting attention.
          </p>
        </div>

        {/* 8 Interactive Intelligence Questions */}
        <div className="mt-6 space-y-2">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.1em] text-[var(--muted)] m-0">
            Ask VERA directly
          </p>
          <div className="flex flex-wrap gap-2">
            {VERA_QUESTIONS.map((item) => (
              <div
                key={item.label}
                className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab(item.targetTab);
                    document
                      .getElementById("vera-signals-section")
                      ?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--ink)] hover:bg-[var(--surface-elevated)] bg-transparent border-0 cursor-pointer transition-colors"
                >
                  {item.label}
                </button>
                <Link
                  href={`/research?q=${encodeURIComponent(item.question)}`}
                  title={`Ask AI Research: ${item.question}`}
                  className="px-2.5 py-1.5 border-l border-[var(--border-soft)] text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-elevated)] inline-flex items-center transition-colors"
                >
                  <Sparkles className="h-3 w-3" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </header>

      <div className="wrap space-y-8">
        {veraQuery.isLoading && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="card-surface h-28 animate-pulse" />
            ))}
          </div>
        )}

        {veraQuery.isError && (
          <div
            role="alert"
            className="rounded-[20px] border border-rose-500/30 bg-rose-500/10 p-5 text-[14px] text-rose-400"
          >
            {(veraQuery.error as Error).message}
          </div>
        )}

        {vera && (
          <>
            {/* 4 Live Regime Summary Cards */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <MagicCard>
                <div className="p-5 space-y-1.5">
                  <div className="flex items-center justify-between text-[12px] text-[var(--muted)]">
                    <span>Market regime</span>
                    <Activity className="h-3.5 w-3.5" />
                  </div>
                  <p className="font-display text-[17px] font-semibold text-[var(--ink)] m-0">
                    {vera.marketRegime.label}
                  </p>
                  <p className="font-mono-num text-[12px] text-[var(--muted)] m-0">
                    24h Breadth: {vera.marketRegime.breadth24hPct}% positive
                  </p>
                </div>
              </MagicCard>

              <MagicCard>
                <div className="p-5 space-y-1.5">
                  <div className="flex items-center justify-between text-[12px] text-[var(--muted)]">
                    <span>Broad vs Narrow sectors</span>
                    <Layers className="h-3.5 w-3.5" />
                  </div>
                  <p className="font-mono-num text-[24px] font-semibold text-[var(--ink)] m-0">
                    {vera.marketRegime.broadStrengthSectors}{" "}
                    <span className="text-[13px] font-normal text-emerald-500">
                      broad
                    </span>{" "}
                    · {vera.marketRegime.narrowPumpSectors}{" "}
                    <span className="text-[13px] font-normal text-amber-500">
                      narrow
                    </span>
                  </p>
                  <p className="text-[12px] text-[var(--muted)] m-0">
                    {vera.sectors.length} tracked sectors
                  </p>
                </div>
              </MagicCard>

              <MagicCard>
                <div className="p-5 space-y-1.5">
                  <div className="flex items-center justify-between text-[12px] text-[var(--muted)]">
                    <span>BTC benchmark</span>
                    <BarChart3 className="h-3.5 w-3.5" />
                  </div>
                  <p className="font-mono-num text-[22px] font-semibold text-[var(--ink)] m-0">
                    {formatUsdCompact(vera.btcBenchmark.priceUsd)}
                  </p>
                  <p className="font-mono-num text-[12px] m-0">
                    <span
                      style={{
                        color:
                          vera.btcBenchmark.percentChange24h >= 0
                            ? "var(--pos)"
                            : "var(--neg)",
                      }}
                    >
                      24h {formatPct(vera.btcBenchmark.percentChange24h)}
                    </span>{" "}
                    <span className="text-[var(--muted)]">
                      · 7d {formatPct(vera.btcBenchmark.percentChange7d)}
                    </span>
                  </p>
                </div>
              </MagicCard>

              <MagicCard>
                <div className="p-5 space-y-1.5">
                  <div className="flex items-center justify-between text-[12px] text-[var(--muted)]">
                    <span>VERA signals detected</span>
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                  </div>
                  <p className="font-mono-num text-[24px] font-semibold text-[var(--ink)] m-0">
                    {vera.accumulationSignals.length +
                      vera.sectorOutperformers.length +
                      vera.abnormalMcVol.length}
                  </p>
                  <p className="font-mono-num text-[12px] text-[var(--muted)] m-0">
                    Top-{vera.universeCount} scan ·{" "}
                    {formatIsoShort(vera.generatedAt)}
                  </p>
                </div>
              </MagicCard>
            </section>

            {/* Executive Regime Diagnosis Bar */}
            <div className="rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-[11.5px] font-mono-num uppercase tracking-[0.12em] text-[var(--muted)] m-0">
                  VERA Live Market Diagnosis
                </p>
                <p className="text-[14.5px] leading-relaxed text-[var(--ink)] m-0">
                  {vera.marketRegime.summary}
                </p>
              </div>
              <Link
                href={`/research?q=${encodeURIComponent(
                  "Give me a full VERA market regime report: which sectors are gaining broad capital, which coins show accumulation-like behaviour, and which opportunities have the strongest evidence?"
                )}`}
                className="button primary shrink-0"
              >
                <Sparkles className="h-4 w-4" />
                Generate AI report
              </Link>
            </div>

            {/* 7-Factor Dynamic Sector Rotation Matrix */}
            <section className="space-y-4" aria-label="Sector rotation scoreboard">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-[var(--ink)] m-0">
                    7-Factor Sector Rotation Engine
                  </h2>
                  <p className="text-[13.5px] text-[var(--muted)] m-0 mt-0.5">
                    Select any sector to inspect its 7 dynamic weights and see
                    whether strength is broad-based or driven by a single coin.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left: Ranked Sector Cards */}
                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {vera.sectors.map((sec) => {
                    const isSelected = activeSector?.id === sec.id;
                    const reg = REGIME_STYLES[sec.regime];
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => setSelectedSectorId(sec.id)}
                        className={`text-left rounded-[20px] border p-4 transition-all cursor-pointer ${
                          isSelected
                            ? "border-[var(--ink)] bg-[var(--surface-elevated)] shadow-md"
                            : "border-[var(--border-soft)] bg-[var(--surface)] hover:border-[var(--border)] hover:bg-[var(--surface-elevated)]/50"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-display text-[15.5px] font-semibold text-[var(--ink)] m-0 truncate">
                              {sec.name}
                            </p>
                            <p className="text-[11.5px] text-[var(--muted)] m-0 truncate">
                              {sec.narrativeTag}
                            </p>
                          </div>
                          <span className="font-mono-num text-[18px] font-bold text-[var(--ink)] shrink-0">
                            {sec.compositeScore}
                          </span>
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2 flex-wrap">
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${reg.badgeClass}`}
                          >
                            {reg.label}
                          </span>
                          <span className="font-mono-num text-[11.5px] text-[var(--muted)]">
                            Breadth {sec.metrics.breadth24hPct}% ·{" "}
                            {sec.assetCount} assets
                          </span>
                        </div>

                        <div className="mt-3 pt-2.5 border-t border-[var(--border-soft)] flex items-center justify-between text-[12px] font-mono-num">
                          <span
                            style={{
                              color:
                                sec.metrics.relativeVsBtc24hPp >= 0
                                  ? "var(--pos)"
                                  : "var(--neg)",
                            }}
                          >
                            vs BTC {sec.metrics.relativeVsBtc24hPp >= 0 ? "+" : ""}
                            {sec.metrics.relativeVsBtc24hPp} pp
                          </span>
                          <span className="text-[var(--muted-dark)]">
                            Vol Δ {sec.metrics.avgVolumeChange24hPct >= 0 ? "+" : ""}
                            {sec.metrics.avgVolumeChange24hPct}%
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Right: Selected Sector 7-Factor Inspector */}
                {activeSector && (
                  <div className="lg:col-span-5">
                    <MagicCard className="rounded-[24px]">
                      <div className="p-5 space-y-5">
                        <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-[var(--border-soft)]">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="font-display text-[19px] font-semibold text-[var(--ink)] m-0">
                                {activeSector.name}
                              </h3>
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                  REGIME_STYLES[activeSector.regime].badgeClass
                                }`}
                              >
                                {REGIME_STYLES[activeSector.regime].label}
                              </span>
                            </div>
                            <p className="text-[12.5px] text-[var(--muted-dark)] mt-1.5 m-0 leading-relaxed">
                              {activeSector.regimeExplanation}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="font-mono-num text-[28px] font-bold text-[var(--ink)] leading-none">
                              {activeSector.compositeScore}
                            </span>
                            <span className="block text-[10.5px] font-mono-num text-[var(--muted)]">
                              / 100
                            </span>
                          </div>
                        </div>

                        {/* All 7 Dynamic Score Bars */}
                        <div className="space-y-2.5">
                          <FactorBar
                            label="Aggregate MC movement"
                            weight="18%"
                            score={activeSector.factors.mcMovementScore}
                          />
                          <FactorBar
                            label="Trading-volume expansion"
                            weight="18%"
                            score={activeSector.factors.volumeExpansionScore}
                          />
                          <FactorBar
                            label="Relative vs BTC"
                            weight="16%"
                            score={activeSector.factors.vsBtcScore}
                          />
                          <FactorBar
                            label="Multi-timeframe momentum"
                            weight="14%"
                            score={activeSector.factors.momentumScore}
                          />
                          <FactorBar
                            label="Sector outperformers"
                            weight="12%"
                            score={activeSector.factors.outperformerScore}
                          />
                          <FactorBar
                            label="Market breadth"
                            weight="12%"
                            score={activeSector.factors.breadthScore}
                          />
                          <FactorBar
                            label="Activity persistence"
                            weight="10%"
                            score={activeSector.factors.persistenceScore}
                          />
                        </div>

                        {/* Top Sector Constituents */}
                        <div className="pt-3 border-t border-[var(--border-soft)] space-y-2">
                          <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)] m-0">
                            Constituents ({activeSector.constituents.length})
                          </p>
                          <div className="divide-y divide-[var(--border-soft)]">
                            {activeSector.constituents.slice(0, 5).map((c) => (
                              <Link
                                key={c.cmcId}
                                href={`/assets/${c.cmcId}`}
                                className="flex items-center justify-between py-2 text-[12.5px] hover:bg-[var(--surface-elevated)] px-1.5 rounded-[8px] transition-colors"
                              >
                                <span className="flex items-center gap-2 font-medium text-[var(--ink)]">
                                  <TokenLogo cmcId={c.cmcId} symbol={c.symbol} size={20} />
                                  <span>
                                    {c.symbol}{" "}
                                    <span className="text-[var(--muted)] font-normal">
                                      {c.name}
                                    </span>
                                  </span>
                                </span>
                                <span className="font-mono-num flex items-center gap-2.5">
                                  <span className="text-[11.5px] text-[var(--muted)]">
                                    vs sec {c.vsSector24hPp >= 0 ? "+" : ""}
                                    {c.vsSector24hPp}pp
                                  </span>
                                  <span
                                    className="font-semibold"
                                    style={{
                                      color:
                                        (c.percentChange24h ?? 0) >= 0
                                          ? "var(--pos)"
                                          : "var(--neg)",
                                    }}
                                  >
                                    {formatPct(c.percentChange24h)}
                                  </span>
                                </span>
                              </Link>
                            ))}
                          </div>
                        </div>
                      </div>
                    </MagicCard>
                  </div>
                )}
              </div>
            </section>

            {/* VERA Live Anomaly & Opportunity Signal Feeds */}
            <section
              id="vera-signals-section"
              className="space-y-4 scroll-mt-24"
              aria-label="VERA live market signals"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-[var(--ink)] m-0">
                    VERA Anomaly &amp; Opportunity Radar
                  </h2>
                  <p className="text-[13.5px] text-[var(--muted)] m-0 mt-0.5">
                    Every signal explains why an asset is attracting attention,
                    backed by deterministic metrics and explicit caveats.
                  </p>
                </div>
              </div>

              {/* Signal Feed Tabs */}
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    {
                      id: "opportunities",
                      label: `Strongest Evidence (${vera.topOpportunities.length})`,
                      icon: ShieldCheck,
                    },
                    {
                      id: "accumulation",
                      label: `Accumulation / Vol vs Price (${vera.accumulationSignals.length})`,
                      icon: Layers,
                    },
                    {
                      id: "outperformers",
                      label: `Sector Outperformers (${vera.sectorOutperformers.length})`,
                      icon: TrendingUp,
                    },
                    {
                      id: "abnormal",
                      label: `Abnormal MC/Vol (${vera.abnormalMcVol.length})`,
                      icon: AlertTriangle,
                    },
                    {
                      id: "weakening",
                      label: `Weakening (${vera.weakeningSignals.length})`,
                      icon: TrendingDown,
                    },
                  ] as const
                ).map(({ id, label, icon: Icon }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setActiveTab(id)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-medium border transition-colors cursor-pointer ${
                        active
                          ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] border-[var(--btn-primary-bg)]"
                          : "bg-[var(--surface)] text-[var(--muted-dark)] border-[var(--border)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)]"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      {label}
                    </button>
                  );
                })}
              </div>

              {activeSignals.length === 0 ? (
                <MagicCard>
                  <div className="p-10 text-center space-y-2">
                    <p className="text-[15px] font-medium text-[var(--ink)] m-0">
                      No anomalies triggered in this category right now
                    </p>
                    <p className="text-[13.5px] text-[var(--muted)] m-0">
                      VERA only surfaces assets that cross deterministic volume,
                      breadth, or relative-strength thresholds.
                    </p>
                  </div>
                </MagicCard>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {activeSignals.map((signal) => (
                    <SignalCard
                      key={`${signal.signalType}-${signal.cmcId}`}
                      signal={signal}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Methodology & Limitations */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <MagicCard>
                <div className="p-5 space-y-2">
                  <h3 className="font-display text-[15px] font-semibold text-[var(--ink)] m-0">
                    VERA Scoring Methodology
                  </h3>
                  <p className="text-[13.5px] leading-relaxed text-[var(--muted-dark)] m-0">
                    {vera.methodology}
                  </p>
                </div>
              </MagicCard>

              <MagicCard>
                <div className="p-5 space-y-2">
                  <h3 className="font-display text-[15px] font-semibold text-[var(--warn)] m-0">
                    Disclosed Limitations
                  </h3>
                  <ul className="list-disc pl-5 space-y-1 text-[13px] text-[var(--muted-dark)] m-0">
                    {vera.limitations.map((lim, i) => (
                      <li key={i}>{lim}</li>
                    ))}
                  </ul>
                </div>
              </MagicCard>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
