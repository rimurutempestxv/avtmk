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
import { Avatar } from "@/components/base/avatar/avatar";
import { FearGreedGauge } from "@/components/charts/fear-greed-gauge";
import { ResearchButton } from "@/components/ui/avt-action-buttons";
import {
  formatIsoShort,
  formatPct,
  formatUsdCompact,
} from "@/components/ui/format";
import { MagicCard } from "@/components/ui/magic-card";
import { DataModeBadge } from "@/components/ui/status-badges";
import { ThinkingLoader } from "@/components/ui/thinking-loader";
import { TokenLogo } from "@/components/ui/token-logo";
import { ListenButton } from "@/components/voice/listen-button";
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
    label: "Where is quiet buying happening?",
    question:
      "In simple plain English, which coins are showing quiet buying right now (lots of trading while price stays calm)?",
    targetTab: "accumulation",
  },
  {
    label: "Which coin groups are getting money?",
    question:
      "In simple plain English, which crypto groups have the whole group rising together vs just one coin pumping?",
    targetTab: "opportunities",
  },
  {
    label: "Which coins are beating their group?",
    question:
      "In simple plain English, which coins are doing much better than other coins in their group and Bitcoin today?",
    targetTab: "outperformers",
  },
  {
    label: "Busy trading, price still calm?",
    question:
      "In simple plain English, which coins have a big jump in trading activity even though their price hasn't jumped yet?",
    targetTab: "accumulation",
  },
  {
    label: "Unusually busy coins right now?",
    question:
      "In simple plain English, which coins are being traded much more heavily than normal for their size today?",
    targetTab: "abnormal",
  },
  {
    label: "Which trends are actually lasting?",
    question:
      "In simple plain English, which crypto themes are actually staying strong over the day, week, and month?",
    targetTab: "opportunities",
  },
  {
    label: "Which coins are cooling off?",
    question:
      "In simple plain English, which coins are losing steam and dropping over both today and the past week?",
    targetTab: "weakening",
  },
  {
    label: "Best-backed coins right now?",
    question:
      "In simple plain English, which coins have the strongest real numbers backing them up right now, and why?",
    targetTab: "opportunities",
  },
];

const REGIME_STYLES: Record<
  SectorRegime,
  { label: string; badgeClass: string }
> = {
  BROAD_STRENGTH: {
    label: "Whole Group Rising",
    badgeClass:
      "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  },
  NARROW_LEADER: {
    label: "Just 1 Coin Pumping",
    badgeClass:
      "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300",
  },
  ACCUMULATING: {
    label: "Quiet Buying",
    badgeClass:
      "border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300",
  },
  ROTATING: {
    label: "Mixed",
    badgeClass:
      "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--muted-dark)]",
  },
  WEAKENING: {
    label: "Cooling Off",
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
          {score.toFixed(0)}/100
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
                    {signal.symbol}
                  </span>
                </div>
                <p className="text-[12px] text-[var(--muted)] m-0 mt-0.5">
                  {signal.sectorName} · Price {formatUsdCompact(signal.priceUsd)}{" "}
                  · Size {formatUsdCompact(signal.marketCapUsd)}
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
                Score {Math.round(signal.evidenceScore)}/100
              </span>
              <span
                className="font-mono-num text-[12px] font-semibold"
                style={{ color: isPos24 ? "var(--pos)" : "var(--neg)" }}
              >
                Today {formatPct(signal.percentChange24h)}
              </span>
            </div>
          </div>

          <div className="rounded-[14px] border border-[var(--border)] bg-[var(--surface-elevated)]/70 p-3.5 space-y-1.5">
            <p className="text-[13.5px] font-semibold text-[var(--ink)] m-0">
              {signal.headline}
            </p>
            <p className="text-[13px] leading-relaxed text-[var(--muted-dark)] m-0">
              {signal.whyAttractingAttention}
            </p>
          </div>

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

        <div className="space-y-2.5 pt-2 border-t border-[var(--border-soft)]">
          <p className="text-[11.5px] text-[var(--muted)] m-0">
            Note: {signal.caveat}
          </p>
          <div className="flex items-center justify-between gap-2">
            <Link
              href={`/assets/${signal.cmcId}`}
              className="text-[12.5px] font-medium text-[var(--muted-dark)] hover:text-[var(--ink)]"
            >
              See price chart
            </Link>
            <ResearchButton
              href={`/research?q=${encodeURIComponent(
                `Explain in simple plain English why ${signal.name} (${signal.symbol}) is getting attention right now using its latest price, trading activity, and 30-day trend.`
              )}`}
              size="sm"
            >
              Ask AVT to explain
            </ResearchButton>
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
          json.error?.message ?? "Could not load VERA right now"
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
            <div className="relative inline-flex items-center justify-center">
              <span
                aria-hidden="true"
                className="avt-radar-ring pointer-events-none absolute -inset-1 rounded-full border border-blue-400/45"
              />
              <Avatar
                size="lg"
                src="/brand/vera-logo.jpg"
                alt="VERA live crypto market guide"
                aria-label="VERA live crypto market guide"
                className="relative z-10 bg-[#0a0a0c] ring-1 ring-sky-400/40"
              />
            </div>
            <ThinkingLoader
              phases={[
                "VERA watching top 100 coins",
                "Checking where money is flowing",
                "Spotting unusual trading",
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
            className="btn-3d-secondary !min-h-[36px] px-4 py-1.5 text-[13px]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        </div>

        <div className="mt-5 space-y-2">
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
            <span className="text-[13px] font-medium text-[var(--muted)]">
              Your Live Crypto Market Guide
            </span>
          </div>
          <p className="intro max-w-2xl">
            She watches the top 100 crypto coins around the clock, tracks where
            money is moving, tells you when a whole group is rising versus just
            one coin jumping, and explains why in plain English.
          </p>
        </div>

        {/* 8 Simple Clickable Questions */}
        <div className="mt-6 space-y-2">
          <p className="text-[12px] font-medium text-[var(--muted)] m-0">
            Tap any question to jump straight to the answer (or tap{" "}
            <Sparkles className="inline h-3 w-3" /> for a full AI breakdown)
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
                  title={`Ask AVT: ${item.question}`}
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
            {/* 4 Plain-English Market Summary Cards */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <MagicCard>
                <div className="p-5 space-y-1.5">
                  <div className="flex items-center justify-between text-[12px] text-[var(--muted)]">
                    <span>Market mood</span>
                    <Activity className="h-3.5 w-3.5" />
                  </div>
                  <p className="font-display text-[17px] font-semibold text-[var(--ink)] m-0">
                    {vera.marketRegime.label}
                  </p>
                  <p className="font-mono-num text-[12px] text-[var(--muted)] m-0">
                    {vera.marketRegime.breadth24hPct}% of top coins are green
                    today
                  </p>
                </div>
              </MagicCard>

              <MagicCard>
                <div className="p-5 space-y-1.5">
                  <div className="flex items-center justify-between text-[12px] text-[var(--muted)]">
                    <span>Healthy vs. hype groups</span>
                    <Layers className="h-3.5 w-3.5" />
                  </div>
                  <p className="font-mono-num text-[24px] font-semibold text-[var(--ink)] m-0">
                    {vera.marketRegime.broadStrengthSectors}{" "}
                    <span className="text-[12.5px] font-normal text-emerald-500">
                      strong
                    </span>{" "}
                    · {vera.marketRegime.narrowPumpSectors}{" "}
                    <span className="text-[12.5px] font-normal text-amber-500">
                      1-coin pump
                    </span>
                  </p>
                  <p className="text-[12px] text-[var(--muted)] m-0">
                    Across {vera.sectors.length} crypto groups
                  </p>
                </div>
              </MagicCard>

              <MagicCard>
                <div className="p-5 space-y-1.5">
                  <div className="flex items-center justify-between text-[12px] text-[var(--muted)]">
                    <span>Bitcoin today</span>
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
                      Today {formatPct(vera.btcBenchmark.percentChange24h)}
                    </span>{" "}
                    <span className="text-[var(--muted)]">
                      · Week {formatPct(vera.btcBenchmark.percentChange7d)}
                    </span>
                  </p>
                </div>
              </MagicCard>

              <MagicCard>
                <div className="p-5 space-y-1.5">
                  <div className="flex items-center justify-between text-[12px] text-[var(--muted)]">
                    <span>VERA highlights</span>
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                  </div>
                  <p className="font-mono-num text-[24px] font-semibold text-[var(--ink)] m-0">
                    {vera.accumulationSignals.length +
                      vera.sectorOutperformers.length +
                      vera.abnormalMcVol.length}
                  </p>
                  <p className="font-mono-num text-[12px] text-[var(--muted)] m-0">
                    Coins flagged · {formatIsoShort(vera.generatedAt)}
                  </p>
                </div>
              </MagicCard>
            </section>

            {/* Plain-English Summary Bar */}
            <div className="rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-[12px] font-semibold text-[var(--muted)] m-0">
                  VERA&apos;s Quick Summary
                </p>
                <p className="text-[14.5px] leading-relaxed text-[var(--ink)] m-0">
                  {vera.marketRegime.summary}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <ListenButton
                  text={`${vera.marketRegime.summary} ${
                    vera.fearAndGreed
                      ? `Crypto mood is at ${vera.fearAndGreed.value} out of 100, which is ${vera.fearAndGreed.classification}.`
                      : ""
                  }`}
                  label="Hear briefing"
                />
                <ResearchButton
                  href={`/research?q=${encodeURIComponent(
                    "Give me a simple, beginner-friendly VERA market summary: which crypto groups are rising together, where is quiet buying happening, and which coins have the best backing right now?"
                  )}`}
                  size="md"
                >
                  Explain it to me
                </ResearchButton>
              </div>
            </div>

            {/* Official CoinMarketCap Fear & Greed Mood Gauge */}
            {vera.fearAndGreed && <FearGreedGauge data={vera.fearAndGreed} />}

            {/* Where Money Is Moving (7 Simple Checks) */}
            <section className="space-y-4" aria-label="Crypto group scores">
              <div>
                <h2 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-[var(--ink)] m-0">
                  Where Money Is Moving (7 Simple Checks)
                </h2>
                <p className="text-[13.5px] text-[var(--muted)] m-0 mt-0.5">
                  Instead of just listing whoever pumped most today, VERA scores
                  each whole group from 0–100 so you can tell real strength
                  apart from one random coin pumping.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left: Ranked Crypto Groups */}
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
                            {sec.metrics.breadth24hPct}% green · {sec.assetCount}{" "}
                            coins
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
                            {sec.metrics.relativeVsBtc24hPp}%
                          </span>
                          <span className="text-[var(--muted-dark)]">
                            Trading {sec.metrics.avgVolumeChange24hPct >= 0 ? "+" : ""}
                            {sec.metrics.avgVolumeChange24hPct}%
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Right: Selected Group Breakdown */}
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

                        {/* 7 Plain-English Checks */}
                        <div className="space-y-2.5">
                          <FactorBar
                            label="Total group value rising"
                            weight="18%"
                            score={activeSector.factors.mcMovementScore}
                          />
                          <FactorBar
                            label="More people trading"
                            weight="18%"
                            score={activeSector.factors.volumeExpansionScore}
                          />
                          <FactorBar
                            label="Beating Bitcoin"
                            weight="16%"
                            score={activeSector.factors.vsBtcScore}
                          />
                          <FactorBar
                            label="Steady trend (day · week · month)"
                            weight="14%"
                            score={activeSector.factors.momentumScore}
                          />
                          <FactorBar
                            label="Standout winners in group"
                            weight="12%"
                            score={activeSector.factors.outperformerScore}
                          />
                          <FactorBar
                            label="Whole group green together"
                            weight="12%"
                            score={activeSector.factors.breadthScore}
                          />
                          <FactorBar
                            label="Lasting interest"
                            weight="10%"
                            score={activeSector.factors.persistenceScore}
                          />
                        </div>

                        {/* Coins in this Group */}
                        <div className="pt-3 border-t border-[var(--border-soft)] space-y-2">
                          <p className="text-[12px] font-semibold text-[var(--muted)] m-0">
                            Top coins in {activeSector.name}
                          </p>
                          <div className="divide-y divide-[var(--border-soft)]">
                            {activeSector.constituents.slice(0, 5).map((c) => (
                              <Link
                                key={c.cmcId}
                                href={`/assets/${c.cmcId}`}
                                className="flex items-center justify-between py-2 text-[12.5px] hover:bg-[var(--surface-elevated)] px-1.5 rounded-[8px] transition-colors"
                              >
                                <span className="flex items-center gap-2 font-medium text-[var(--ink)]">
                                  <TokenLogo
                                    cmcId={c.cmcId}
                                    symbol={c.symbol}
                                    size={20}
                                  />
                                  <span>
                                    {c.symbol}{" "}
                                    <span className="text-[var(--muted)] font-normal">
                                      {c.name}
                                    </span>
                                  </span>
                                </span>
                                <span className="font-mono-num flex items-center gap-2.5">
                                  <span className="text-[11.5px] text-[var(--muted)]">
                                    vs group {c.vsSector24hPp >= 0 ? "+" : ""}
                                    {c.vsSector24hPp}%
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

            {/* VERA Live Coins Watch */}
            <section
              id="vera-signals-section"
              className="space-y-4 scroll-mt-24"
              aria-label="Coins attracting attention"
            >
              <div>
                <h2 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-[var(--ink)] m-0">
                  Coins Attracting Attention Right Now
                </h2>
                <p className="text-[13.5px] text-[var(--muted)] m-0 mt-0.5">
                  VERA explains in plain English why each coin stood out, plus
                  an honest note on what the numbers do and don&apos;t prove.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {(
                  [
                    {
                      id: "opportunities",
                      label: `Best Backed (${vera.topOpportunities.length})`,
                      icon: ShieldCheck,
                    },
                    {
                      id: "accumulation",
                      label: `Quiet Buying (${vera.accumulationSignals.length})`,
                      icon: Layers,
                    },
                    {
                      id: "outperformers",
                      label: `Group Leaders (${vera.sectorOutperformers.length})`,
                      icon: TrendingUp,
                    },
                    {
                      id: "abnormal",
                      label: `Unusually Busy (${vera.abnormalMcVol.length})`,
                      icon: AlertTriangle,
                    },
                    {
                      id: "weakening",
                      label: `Cooling Off (${vera.weakeningSignals.length})`,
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
                      Nothing unusual spotted in this category right now
                    </p>
                    <p className="text-[13.5px] text-[var(--muted)] m-0">
                      VERA only flags coins when real trading or price numbers
                      clearly stand out.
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

            {/* Official CoinMarketCap Narratives & Categories (/v1/cryptocurrency/categories) */}
            {vera.cmcCategories && vera.cmcCategories.length > 0 && (
              <section className="space-y-4" aria-label="Official CoinMarketCap categories">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h2 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-[var(--ink)] m-0">
                      Hottest CoinMarketCap Categories Today
                    </h2>
                    <p className="text-[13.5px] text-[var(--muted)] m-0 mt-0.5">
                      Live market value and 24h trading shifts across official CoinMarketCap crypto themes.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {vera.cmcCategories.slice(0, 9).map((cat) => {
                    const isUp = cat.marketCapChange24h >= 0;
                    return (
                      <MagicCard key={cat.id} className="rounded-[20px]">
                        <div className="p-4 space-y-2.5 h-full flex flex-col justify-between">
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-display text-[15px] font-semibold text-[var(--ink)] leading-snug">
                                {cat.title}
                              </span>
                              <span
                                className="rounded-full px-2 py-0.5 font-mono-num text-[11.5px] font-semibold shrink-0"
                                style={{
                                  color: isUp ? "var(--pos)" : "var(--neg)",
                                  backgroundColor: isUp
                                    ? "rgba(16, 185, 129, 0.12)"
                                    : "rgba(244, 63, 94, 0.12)",
                                }}
                              >
                                {isUp ? "+" : ""}
                                {cat.marketCapChange24h.toFixed(2)}%
                              </span>
                            </div>
                            {cat.description && (
                              <p className="text-[12px] text-[var(--muted)] line-clamp-2 m-0 leading-relaxed">
                                {cat.description}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-soft)] text-[11.5px] font-mono-num text-[var(--muted)]">
                            <span>
                              Size:{" "}
                              <strong className="text-[var(--ink)]">
                                {formatUsdCompact(cat.marketCapUsd)}
                              </strong>
                            </span>
                            <span>
                              Vol:{" "}
                              <strong
                                style={{
                                  color:
                                    cat.volumeChange24h >= 0
                                      ? "var(--pos)"
                                      : "var(--neg)",
                                }}
                              >
                                {cat.volumeChange24h >= 0 ? "+" : ""}
                                {cat.volumeChange24h.toFixed(1)}%
                              </strong>
                            </span>
                            <span>{cat.numTokens} coins</span>
                          </div>
                        </div>
                      </MagicCard>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Official CoinMarketCap Attention & Trending Radar */}
            {vera.trendingRadar &&
              (vera.trendingRadar.mostVisited.length > 0 ||
                vera.trendingRadar.trendingLatest.length > 0) && (
                <section className="space-y-4" aria-label="CoinMarketCap trending and most visited">
                  <div>
                    <h2 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-[var(--ink)] m-0">
                      Attention Radar: What People Are Checking Most
                    </h2>
                    <p className="text-[13.5px] text-[var(--muted)] m-0 mt-0.5">
                      Live CoinMarketCap page visits and trending coins right now. Compare crowd attention against real price movement.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <MagicCard className="rounded-[22px]">
                      <div className="p-5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display text-[16px] font-semibold text-[var(--ink)] m-0">
                            Most Visited on CoinMarketCap
                          </h3>
                          <span className="font-mono-num text-[11px] text-[var(--muted)]">
                            Live Crowd Interest
                          </span>
                        </div>
                        <div className="divide-y divide-[var(--border-soft)]">
                          {vera.trendingRadar.mostVisited.slice(0, 6).map((coin, idx) => {
                            const isUp = (coin.percentChange24h ?? 0) >= 0;
                            return (
                              <Link
                                key={`mv-${coin.cmcId}`}
                                href={`/assets/${coin.cmcId}`}
                                className="flex items-center justify-between gap-3 py-2.5 hover:bg-[var(--surface-elevated)]/60 px-2 -mx-2 rounded-[10px] transition-colors"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="font-mono-num text-[11.5px] text-[var(--muted)] w-4">
                                    {idx + 1}
                                  </span>
                                  <TokenLogo
                                    cmcId={coin.cmcId}
                                    symbol={coin.symbol}
                                    size={22}
                                  />
                                  <div className="min-w-0">
                                    <span className="text-[13.5px] font-semibold text-[var(--ink)] truncate block">
                                      {coin.name}
                                    </span>
                                    <span className="font-mono-num text-[11px] text-[var(--muted)]">
                                      {coin.symbol}
                                    </span>
                                  </div>
                                </div>
                                <div className="flex items-center gap-3 font-mono-num shrink-0">
                                  <span className="text-[12.5px] text-[var(--muted-dark)]">
                                    {formatUsdCompact(coin.priceUsd)}
                                  </span>
                                  <span
                                    className="text-[12px] font-semibold w-16 text-right"
                                    style={{
                                      color: isUp ? "var(--pos)" : "var(--neg)",
                                    }}
                                  >
                                    {formatPct(coin.percentChange24h)}
                                  </span>
                                </div>
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    </MagicCard>

                    <MagicCard className="rounded-[22px]">
                      <div className="p-5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display text-[16px] font-semibold text-[var(--ink)] m-0">
                            Trending Now on CoinMarketCap
                          </h3>
                          <span className="font-mono-num text-[11px] text-[var(--muted)]">
                            Fastest Rising Buzz
                          </span>
                        </div>
                        <div className="divide-y divide-[var(--border-soft)]">
                          {vera.trendingRadar.trendingLatest.slice(0, 6).map((coin, idx) => {
                            const isUp = (coin.percentChange24h ?? 0) >= 0;
                            return (
                              <Link
                                key={`tr-${coin.cmcId}`}
                                href={`/assets/${coin.cmcId}`}
                                className="flex items-center justify-between gap-3 py-2.5 hover:bg-[var(--surface-elevated)]/60 px-2 -mx-2 rounded-[10px] transition-colors"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="font-mono-num text-[11.5px] text-[var(--muted)] w-4">
                                    {idx + 1}
                                  </span>
                                  <TokenLogo
                                    cmcId={coin.cmcId}
                                    symbol={coin.symbol}
                                    size={22}
                                  />
                                  <div className="min-w-0">
                                    <span className="text-[13.5px] font-semibold text-[var(--ink)] truncate block">
                                      {coin.name}
                                    </span>
                                    <span className="font-mono-num text-[11px] text-[var(--muted)]">
                                      {coin.symbol}
                                    </span>
                                  </div>
                                </div>
                                <div className="flex items-center gap-3 font-mono-num shrink-0">
                                  <span className="text-[12.5px] text-[var(--muted-dark)]">
                                    {formatUsdCompact(coin.priceUsd)}
                                  </span>
                                  <span
                                    className="text-[12px] font-semibold w-16 text-right"
                                    style={{
                                      color: isUp ? "var(--pos)" : "var(--neg)",
                                    }}
                                  >
                                    {formatPct(coin.percentChange24h)}
                                  </span>
                                </div>
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    </MagicCard>
                  </div>
                </section>
              )}

            {/* How VERA Works & Honest Notes */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <MagicCard>
                <div className="p-5 space-y-2">
                  <h3 className="font-display text-[15px] font-semibold text-[var(--ink)] m-0">
                    How VERA Scores Each Group
                  </h3>
                  <p className="text-[13.5px] leading-relaxed text-[var(--muted-dark)] m-0">
                    {vera.methodology}
                  </p>
                </div>
              </MagicCard>

              <MagicCard>
                <div className="p-5 space-y-2">
                  <h3 className="font-display text-[15px] font-semibold text-[var(--warn)] m-0">
                    Good to Keep in Mind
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
