"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Database,
  Play,
  Radar,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import SplitText from "@/components/SplitText";
import { MarketBubbles } from "@/components/charts/market-bubbles";
import {
  formatIsoShort,
  formatPct,
  formatUsdCompact,
} from "@/components/ui/format";
import { MagicCard } from "@/components/ui/magic-card";
import { ClassificationBadge } from "@/components/ui/status-badges";
import { ThinkingLoader } from "@/components/ui/thinking-loader";
import { Link000, Link002 } from "@/src/components/ui/skiper-ui/skiper40";
import type { MarketOverviewPayload } from "@/src/modules/market/service";
import type { ResearchReportResponse } from "@/src/shared/types";

type FilterKind = "all" | "gainers" | "decliners";

const LIVE_WORKBENCH_PROMPTS = [
  "Compare BTC, ETH, and HYPE over the last 30 days.",
  "Flag 24h statistical volume anomalies across top layer-1s.",
  "Which outperformed over 90 days: SOL or ETH?",
  "Summarize global crypto market cap and BTC dominance.",
];

const WORKBENCH_PHASES = [
  "Ask any market question",
  "Verify CoinMarketCap IDs",
  "Trust backend decimal.js",
];

export default function OverviewPage() {
  const [filter, setFilter] = useState<FilterKind>("all");
  const [moverMode, setMoverMode] = useState<"gainers" | "decliners">("gainers");
  const [promptIndex, setPromptIndex] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setPromptIndex((prev) => (prev + 1) % LIVE_WORKBENCH_PROMPTS.length);
    }, 3400);
    return () => window.clearInterval(id);
  }, []);

  const overviewQuery = useQuery<{
    success: boolean;
    data: MarketOverviewPayload;
  }>({
    queryKey: ["market-overview"],
    queryFn: async () => {
      const res = await fetch("/api/market/overview");
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message ?? "Failed to load market overview");
      }
      return json;
    },
  });

  const ledgerPreviewQuery = useQuery<{
    success: boolean;
    data: { reports: ResearchReportResponse[] };
  }>({
    queryKey: ["overview-evidence-preview"],
    queryFn: async () => {
      const res = await fetch("/api/research?limit=3");
      return res.json();
    },
    staleTime: 60 * 1000,
  });

  const overview = overviewQuery.data?.data;
  const recentReports = ledgerPreviewQuery.data?.data?.reports ?? [];
  const activePrompt = LIVE_WORKBENCH_PROMPTS[promptIndex] ?? LIVE_WORKBENCH_PROMPTS[0]!;

  const filteredHighlights = (overview?.highlights ?? []).filter((asset) => {
    if (filter === "gainers") return (asset.percentChange24h ?? 0) >= 0;
    if (filter === "decliners") return (asset.percentChange24h ?? 0) < 0;
    return true;
  });

  const activeMovers =
    moverMode === "gainers"
      ? (overview?.topGainers ?? [])
      : (overview?.topLosers ?? []);

  return (
    <div className="pb-12">
      {/* Centered Editorial Hero — AVT centered cleanly with Ask · Verify · Trust (zero dash) */}
      <section className="wrap relative pt-14 sm:pt-18 pb-12 text-center">
        <div className="mx-auto max-w-2xl space-y-5">
          <div className="flex flex-col items-center justify-center gap-2">
            <SplitText
              text="AVT"
              tag="h1"
              trigger="load"
              effect="rise"
              delay={40}
              duration={0.75}
              textAlign="center"
              className="font-display text-[52px] sm:text-[68px] font-bold tracking-[-0.045em] leading-[1] text-[var(--ink)] m-0"
            />
            <p className="text-[12.5px] sm:text-[13.5px] font-medium uppercase tracking-[0.28em] text-[var(--muted-dark)] m-0">
              Ask · Verify · Trust
            </p>
          </div>

          <p className="mx-auto max-w-xl text-[15px] sm:text-[16px] leading-[1.65] text-[var(--muted)] m-0">
            <span className="text-[var(--ink)] font-medium">
              Live CoinMarketCap market intelligence,
            </span>{" "}
            verified and reproducible.
            <br className="hidden sm:inline" /> Ask any market question and{" "}
            <span className="text-[var(--ink)] font-medium">
              inspect every source formula.
            </span>
          </p>

          {/* Glowing Solid Pill CTA over Subtle Monochrome Dot Field */}
          <div className="relative pt-5 pb-7 flex flex-wrap items-center justify-center gap-3">
            <div
              aria-hidden="true"
              className="hero-dot-field pointer-events-none absolute inset-x-0 -inset-y-3 mx-auto max-w-md"
            />
            <Link
              href="/research"
              className="hero-pill-cta relative z-10 inline-flex items-center justify-center rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] px-7 py-3 text-[14px] font-semibold tracking-[-0.01em] hover:opacity-92 active:scale-[0.98] transition-all"
            >
              Ask AVT
            </Link>
            <Link
              href="/vera"
              className="relative z-10 inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] px-5 py-3 text-[13.5px] font-medium hover:bg-[var(--surface-elevated)] active:scale-[0.98] transition-all"
            >
              <Radar className="h-4 w-4" aria-hidden="true" />
              Meet VERA
            </Link>
          </div>
        </div>
      </section>

      {/* Filter Pill Bar */}
      <section className="wrap space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "all", label: "All" },
                { id: "gainers", label: "24h Gainers" },
                { id: "decliners", label: "24h Decliners" },
              ] as const
            ).map((pill) => {
              const active = filter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilter(pill.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-medium border transition-colors cursor-pointer ${
                    active
                      ? "bg-[var(--surface-elevated)] text-[var(--ink)] border-[var(--border)]"
                      : "bg-transparent text-[var(--muted)] border-[var(--border-soft)] hover:text-[var(--ink)] hover:bg-[var(--surface)]"
                  }`}
                >
                  {pill.label}
                  <ChevronDown className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => overviewQuery.refetch()}
            aria-label="Refresh live market data"
            className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium border border-[var(--border-soft)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)] hover:border-[var(--border)] transition-colors cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        </div>

        {overviewQuery.isLoading && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="showcase-stage animate-pulse" />
            ))}
          </div>
        )}

        {overviewQuery.isError && (
          <div
            role="alert"
            className="rounded-[24px] border border-rose-500/30 bg-rose-500/10 p-5 text-[14px] text-rose-400"
          >
            {(overviewQuery.error as Error).message}
          </div>
        )}

        {overview && (
          <>
            {/* 2-Column Matte Showcase Bento Grid */}
            <section
              className="grid grid-cols-1 md:grid-cols-2 gap-5"
              aria-label="AVT live intelligence showcase"
            >
              {/* Card 1 (Top-Left): Global Market Crypto Bubbles (BTC, ETH, HYPE + Top MC tokens, green if +, red if -) */}
              <MagicCard className="rounded-[26px]">
                <div className="showcase-stage border-0 bg-transparent !justify-between gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-[16px] font-semibold text-[var(--ink)] m-0">
                        Global Market Bubbles
                      </h2>
                      <p className="font-mono-num text-[12px] text-[var(--muted)] m-0 mt-0.5">
                        Cap{" "}
                        <strong className="text-[var(--ink)] font-medium">
                          {formatUsdCompact(overview.global.totalMarketCapUsd)}
                        </strong>{" "}
                        · 24h Vol{" "}
                        <strong className="text-[var(--ink)] font-medium">
                          {formatUsdCompact(overview.global.totalVolume24hUsd)}
                        </strong>
                      </p>
                    </div>
                    <span
                      className="rounded-full px-2.5 py-1 font-mono-num text-[12px] font-semibold border"
                      style={{
                        color:
                          (overview.global.totalMarketCapChange24h ?? 0) >= 0
                            ? "var(--pos)"
                            : "var(--neg)",
                        borderColor:
                          (overview.global.totalMarketCapChange24h ?? 0) >= 0
                            ? "rgba(16, 185, 129, 0.35)"
                            : "rgba(244, 63, 94, 0.35)",
                        backgroundColor:
                          (overview.global.totalMarketCapChange24h ?? 0) >= 0
                            ? "rgba(16, 185, 129, 0.1)"
                            : "rgba(244, 63, 94, 0.1)",
                      }}
                    >
                      24h {formatPct(overview.global.totalMarketCapChange24h)}
                    </span>
                  </div>

                  <MarketBubbles
                    tokens={
                      overview.bubbleTokens?.length
                        ? overview.bubbleTokens
                        : overview.highlights
                    }
                  />

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11.5px] text-[var(--muted)] font-mono-num">
                      Green (+) · Red (−) · Sized by market cap
                    </span>
                    <div className="flex items-center gap-2">
                      <Link
                        href="/compare"
                        aria-label="Compare major market-cap tokens"
                        className="h-8 w-8 rounded-full bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--muted-dark)] hover:text-[var(--ink)] inline-flex items-center justify-center hover:bg-[var(--surface-hover)] transition-colors"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>
              </MagicCard>

              {/* Card 2 (Top-Right): Animated Launch AI Research Workbench */}
              <MagicCard className="rounded-[26px]">
                <div className="showcase-stage border-0 bg-transparent !justify-between items-center text-center gap-5">
                  {/* Top status row with live looping ThinkingLoader */}
                  <div className="w-full flex items-center justify-between gap-2">
                    <ThinkingLoader
                      phases={WORKBENCH_PHASES}
                      interval={2300}
                      loop
                      size="sm"
                    />
                    <span className="font-mono-num text-[11px] text-[var(--muted)] rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1">
                      {overview.dataMode === "LIVE" ? "LIVE CMC" : "DEMO"}
                    </span>
                  </div>

                  {/* Animated Orbital Launch Orb */}
                  <div className="relative flex flex-col items-center justify-center py-2">
                    <div className="relative flex items-center justify-center">
                      <span
                        aria-hidden="true"
                        className="avt-radar-ring pointer-events-none absolute h-20 w-20 rounded-full border border-[var(--ink)]/25"
                      />
                      <span
                        aria-hidden="true"
                        className="avt-radar-ring-delayed pointer-events-none absolute h-20 w-20 rounded-full border border-[var(--ink)]/20"
                      />
                      <Link
                        href="/research"
                        aria-label="Launch AVT AI Research Workbench"
                        className="group/orb relative z-10 h-16 w-16 rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] ring-[10px] ring-[var(--surface-elevated)] inline-flex items-center justify-center shadow-lg transition-transform duration-200 hover:scale-108 active:scale-95"
                      >
                        <ArrowUpRight className="h-6 w-6 transition-transform duration-200 group-hover/orb:translate-x-0.5 group-hover/orb:-translate-y-0.5" />
                      </Link>
                    </div>

                    <div className="mt-5 space-y-1">
                      <p className="font-display text-[17px] font-semibold text-[var(--ink)] m-0">
                        AI Research Workbench
                      </p>
                      <p className="text-[12.5px] text-[var(--muted)] m-0">
                        Click a live prompt or launch a custom market inquiry
                      </p>
                    </div>
                  </div>

                  {/* Animated Live Cycling Prompt Bar + Quick Action */}
                  <div className="w-full space-y-2.5">
                    <Link
                      href={`/research?q=${encodeURIComponent(activePrompt)}`}
                      className="group/prompt flex items-center justify-between gap-3 w-full rounded-[14px] border border-[var(--border)] bg-[var(--surface-elevated)]/90 hover:border-[var(--muted)] px-3.5 py-2.5 text-left transition-all"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Sparkles className="h-3.5 w-3.5 text-[var(--ink)] shrink-0" />
                        <span
                          key={promptIndex}
                          className="text-[12.5px] text-[var(--ink)] truncate animate-in fade-in slide-in-from-bottom-1 duration-300"
                        >
                          {activePrompt}
                        </span>
                      </span>
                      <span className="h-7 w-7 rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] inline-flex items-center justify-center shrink-0 transition-transform group-hover/prompt:scale-105">
                        <Play className="h-3 w-3 fill-current" />
                      </span>
                    </Link>

                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      {[
                        { label: "BTC vs ETH 30d", q: "Compare BTC and ETH over the last 30 days. Which performed better?" },
                        { label: "HYPE Analysis", q: "Analyze Hyperliquid (HYPE) over the last 30 days including returns and volume." },
                        { label: "Volume Anomalies", q: "Compare BTC, ETH, and SOL over the last 90 days and flag statistical volume anomalies." },
                      ].map((chip) => (
                        <Link
                          key={chip.label}
                          href={`/research?q=${encodeURIComponent(chip.q)}`}
                          className="rounded-full border border-[var(--border-soft)] bg-[var(--surface-elevated)]/60 hover:bg-[var(--surface-hover)] px-2.5 py-1 text-[11px] font-medium text-[var(--muted-dark)] hover:text-[var(--ink)] transition-colors"
                        >
                          {chip.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              </MagicCard>

              {/* Card 3 (Bottom-Left): Top 5 Movers — Top 5 Pumped (Gainers) & Top 5 Dumped (Decliners) per 24h */}
              <MagicCard className="rounded-[26px]">
                <div className="showcase-stage border-0 bg-transparent !justify-between gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {moverMode === "gainers" ? (
                        <TrendingUp
                          className="h-4 w-4"
                          style={{ color: "var(--pos)" }}
                          aria-hidden="true"
                        />
                      ) : (
                        <TrendingDown
                          className="h-4 w-4"
                          style={{ color: "var(--neg)" }}
                          aria-hidden="true"
                        />
                      )}
                      <div>
                        <h2 className="font-display text-[16px] font-semibold text-[var(--ink)] m-0">
                          Top 5 Movers · 24h
                        </h2>
                        <p className="text-[11.5px] text-[var(--muted)] m-0">
                          {moverMode === "gainers"
                            ? "Biggest 24h pumps across top 100 assets"
                            : "Steepest 24h dumps across top 100 assets"}
                        </p>
                      </div>
                    </div>

                    <div className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-elevated)] border border-[var(--border)] p-0.5">
                      <button
                        type="button"
                        onClick={() => setMoverMode("gainers")}
                        className={`rounded-full px-3 py-1 text-[12px] font-medium border-0 cursor-pointer transition-colors ${
                          moverMode === "gainers"
                            ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)]"
                            : "bg-transparent text-[var(--muted)] hover:text-[var(--ink)]"
                        }`}
                      >
                        Top 5 Pumps
                      </button>
                      <button
                        type="button"
                        onClick={() => setMoverMode("decliners")}
                        className={`rounded-full px-3 py-1 text-[12px] font-medium border-0 cursor-pointer transition-colors ${
                          moverMode === "decliners"
                            ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)]"
                            : "bg-transparent text-[var(--muted)] hover:text-[var(--ink)]"
                        }`}
                      >
                        Top 5 Dumps
                      </button>
                    </div>
                  </div>

                  {/* Strictly Top 5 Ranked Rows */}
                  <div className="showcase-inner !p-3 divide-y divide-[var(--border)]">
                    {activeMovers.length === 0 ? (
                      <p className="text-[13px] text-[var(--muted)] py-4 px-2 m-0 text-center">
                        No matching 24h movers in current sample.
                      </p>
                    ) : (
                      activeMovers.slice(0, 5).map((asset, idx) => {
                        const isPos = (asset.percentChange24h ?? 0) >= 0;
                        return (
                          <Link
                            key={asset.cmcId}
                            href={`/assets/${asset.cmcId}`}
                            className="flex items-center justify-between gap-3 py-2.5 px-2 hover:bg-[var(--surface)] rounded-[10px] transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="font-mono-num text-[11px] font-semibold text-[var(--muted)] w-5 text-center">
                                #{idx + 1}
                              </span>
                              <div className="min-w-0">
                                <p className="text-[13.5px] font-medium text-[var(--ink)] truncate m-0">
                                  {asset.name}{" "}
                                  <span className="font-mono-num text-[11.5px] text-[var(--muted)]">
                                    {asset.symbol}
                                  </span>
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 shrink-0 font-mono-num">
                              <span className="text-[12.5px] text-[var(--muted-dark)] hidden sm:inline">
                                {formatUsdCompact(asset.priceUsd)}
                              </span>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
                                  isPos
                                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                    : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                }`}
                              >
                                {formatPct(asset.percentChange24h)}
                              </span>
                            </div>
                          </Link>
                        );
                      })
                    )}
                  </div>
                </div>
              </MagicCard>

              {/* Card 4 (Bottom-Right): Upgraded Evidence Ledger with Live Persisted Audit Trail */}
              <MagicCard className="rounded-[26px]">
                <div className="showcase-stage border-0 bg-transparent !justify-between gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-[var(--ink)]" aria-hidden="true" />
                      <div>
                        <h2 className="font-display text-[16px] font-semibold text-[var(--ink)] m-0">
                          Evidence Ledger
                        </h2>
                        <p className="text-[11.5px] text-[var(--muted)] m-0">
                          Auditable CoinMarketCap provenance &amp; decimal.js proofs
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] px-3 py-1 text-[11px] font-semibold">
                      {recentReports.length > 0
                        ? `${recentReports.length} Recent`
                        : "Verified"}
                    </span>
                  </div>

                  {/* 3-Step Verification Pipeline Strip */}
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { step: "01", label: "CMC IDs", sub: "Canonical map" },
                      { step: "02", label: "decimal.js", sub: "Exact math" },
                      { step: "03", label: "Postgres", sub: "Saved proof" },
                    ].map((item) => (
                      <div
                        key={item.step}
                        className="rounded-[12px] border border-[var(--border)] bg-[var(--surface-elevated)]/80 px-2.5 py-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono-num text-[10px] text-[var(--muted)]">
                            {item.step}
                          </span>
                          <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                        </div>
                        <p className="text-[12px] font-semibold text-[var(--ink)] m-0 mt-1">
                          {item.label}
                        </p>
                        <p className="text-[10.5px] text-[var(--muted)] m-0">
                          {item.sub}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Live Persisted Audit Records */}
                  <div className="showcase-inner !p-3 space-y-2">
                    {recentReports.length > 0 ? (
                      recentReports.slice(0, 2).map((rpt) => {
                        const firstFinding = rpt.findings[0];
                        return (
                          <Link
                            key={rpt.researchId}
                            href={`/research?id=${encodeURIComponent(rpt.researchId)}`}
                            className="block rounded-[12px] border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-hover)]/50 p-3 space-y-1.5 transition-colors"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono-num text-[11.5px] font-semibold text-[var(--ink)] flex items-center gap-1.5">
                                <Database className="h-3 w-3 text-[var(--muted)]" />
                                {rpt.researchId}
                              </span>
                              {firstFinding && (
                                <ClassificationBadge
                                  classification={firstFinding.classification}
                                />
                              )}
                            </div>
                            <p className="text-[12.5px] text-[var(--muted-dark)] line-clamp-1 m-0">
                              {rpt.question}
                            </p>
                            <p className="font-mono-num text-[11px] text-[var(--muted)] m-0">
                              {rpt.findings.length} findings · {rpt.evidence.length} evidence ·{" "}
                              {formatIsoShort(rpt.generatedAt)}
                            </p>
                          </Link>
                        );
                      })
                    ) : (
                      <div className="p-2 text-[12.5px] text-[var(--muted)] space-y-1">
                        <p className="text-[var(--ink)] font-medium m-0">
                          Ready to record your first audit trail
                        </p>
                        <p className="m-0">
                          Every AI query stores its exact CMC endpoint, UTC
                          timestamps, and reproducible calculation inputs.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-0.5 text-[13px] font-medium">
                    <Link002 href="/evidence" className="w-fit text-[var(--ink)]">
                      Open full evidence ledger
                    </Link002>
                    <Link
                      href="/evidence"
                      aria-label="Inspect full evidence ledger"
                      className="h-8 w-8 rounded-full bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--ink)] inline-flex items-center justify-center hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      <ArrowUpRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              </MagicCard>
            </section>

            {/* Live Market Highlights Table */}
            <MagicCard className="rounded-[26px]">
              <div className="px-6 py-4 border-b border-[var(--border-soft)] flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-[16px] font-semibold text-[var(--ink)] m-0">
                  Live market highlights (USD)
                </h2>
                <span className="font-mono-num text-[12px] text-[var(--muted)]">
                  {overview.meta.listings.endpoint} ·{" "}
                  {formatIsoShort(overview.meta.listings.retrievedAt)}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[14px]">
                  <thead>
                    <tr className="border-b border-[var(--border-soft)] bg-[var(--surface-elevated)]/50 text-[12px] text-[var(--muted)] font-medium">
                      <th className="py-3 px-6">Asset (CMC ID)</th>
                      <th className="py-3 px-4 text-right">Price (USD)</th>
                      <th className="py-3 px-4 text-right">24h</th>
                      <th className="py-3 px-4 text-right">7d</th>
                      <th className="py-3 px-4 text-right">Market cap</th>
                      <th className="py-3 px-4 text-right">24h volume</th>
                      <th className="py-3 px-6 text-right">Research</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-soft)] font-mono-num">
                    {filteredHighlights.map((a) => (
                      <tr
                        key={a.cmcId}
                        className="hover:bg-[var(--surface-elevated)]/50 transition-colors"
                      >
                        <td className="py-3.5 px-6 font-sans">
                          <Link
                            href={`/assets/${a.cmcId}`}
                            className="font-medium text-[var(--ink)] hover:underline"
                          >
                            {a.name}
                          </Link>{" "}
                          <span className="font-mono-num text-[12px] text-[var(--muted)]">
                            {a.symbol} #{a.cmcId}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right text-[var(--ink)]">
                          {formatUsdCompact(a.priceUsd)}
                        </td>
                        <td
                          className="py-3.5 px-4 text-right"
                          style={{
                            color:
                              (a.percentChange24h ?? 0) >= 0
                                ? "var(--pos)"
                                : "var(--neg)",
                          }}
                        >
                          {formatPct(a.percentChange24h)}
                        </td>
                        <td
                          className="py-3.5 px-4 text-right"
                          style={{
                            color:
                              (a.percentChange7d ?? 0) >= 0
                                ? "var(--pos)"
                                : "var(--neg)",
                          }}
                        >
                          {formatPct(a.percentChange7d)}
                        </td>
                        <td className="py-3.5 px-4 text-right text-[var(--muted-dark)]">
                          {formatUsdCompact(a.marketCapUsd)}
                        </td>
                        <td className="py-3.5 px-4 text-right text-[var(--muted-dark)]">
                          {formatUsdCompact(a.volume24hUsd)}
                        </td>
                        <td className="py-3.5 px-6 text-right font-sans">
                          <Link000
                            href={`/research?q=${encodeURIComponent(`Analyze ${a.symbol} over the last 30 days including returns and volume.`)}`}
                            className="inline-flex text-[13px] font-medium text-[var(--ink)]"
                          >
                            Analyze
                          </Link000>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </MagicCard>
          </>
        )}
      </section>
    </div>
  );
}
