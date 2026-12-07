"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Bell,
  ChevronDown,
  GitCompareArrows,
  LayoutDashboard,
  Play,
  Radar,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import SplitText from "@/components/SplitText";
import { MarketBubbles } from "@/components/charts/market-bubbles";
import { AnimatedDotField } from "@/components/ui/animated-dot-field";
import { CoinMarketCapLogo } from "@/components/ui/brand-logos";
import {
  formatIsoShort,
  formatPct,
  formatUsdCompact,
} from "@/components/ui/format";
import { MagicCard } from "@/components/ui/magic-card";
import { ThinkingLoader } from "@/components/ui/thinking-loader";
import { TokenLogo } from "@/components/ui/token-logo";
import { Link000, Link002 } from "@/src/components/ui/skiper-ui/skiper40";
import type { MarketOverviewPayload } from "@/src/modules/market/service";
import type {
  SectorRegime,
  VeraIntelligenceSnapshot,
} from "@/src/modules/vera/engine";

type FilterKind = "all" | "gainers" | "decliners";

const SITE_SUBSECTIONS = [
  {
    label: "Overview",
    desc: "Live Top 20 bubbles, movers & market snapshot",
    href: "/",
    icon: LayoutDashboard,
  },
  {
    label: "VERA Intelligence",
    desc: "7-factor sector rotation, breadth & anomaly radar",
    href: "/vera",
    icon: Radar,
  },
  {
    label: "AI Research Workbench",
    desc: "Ask market questions verified with decimal.js",
    href: "/research",
    icon: Sparkles,
  },
  {
    label: "Asset Comparison",
    desc: "Compare 2–5 CMC IDs across aligned UTC windows",
    href: "/compare",
    icon: GitCompareArrows,
  },
  {
    label: "Evidence Ledger",
    desc: "Audit saved reports, formulas & CMC snapshots",
    href: "/evidence",
    icon: ShieldCheck,
  },
  {
    label: "Watchlist & Alerts",
    desc: "Saved tokens & USD price-threshold alerts",
    href: "/watchlist",
    icon: Bell,
  },
  {
    label: "Web3 Wallet Auth",
    desc: "Sign in with EVM (MetaMask) or Solana (Phantom)",
    href: "/login",
    icon: Wallet,
  },
] as const;

const LIVE_WORKBENCH_PROMPTS = [
  "Compare BTC, ETH, and HYPE over the last 30 days.",
  "Which sectors are gaining broad-based capital according to VERA?",
  "Flag 24h statistical volume anomalies across top layer-1s.",
  "Which coins show rising volume without significant price appreciation?",
];

const WORKBENCH_PHASES = [
  "Ask any market question",
  "Verify CoinMarketCap IDs",
  "Trust backend decimal.js",
];

const REGIME_BADGE: Record<SectorRegime, { label: string; cls: string }> = {
  BROAD_STRENGTH: {
    label: "Broad Strength",
    cls: "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  },
  NARROW_LEADER: {
    label: "Single-Coin Pump",
    cls: "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300",
  },
  ACCUMULATING: {
    label: "Accumulating",
    cls: "border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300",
  },
  ROTATING: {
    label: "Rotating",
    cls: "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--muted-dark)]",
  },
  WEAKENING: {
    label: "Weakening",
    cls: "border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300",
  },
};

export default function OverviewPage() {
  const [filter, setFilter] = useState<FilterKind>("all");
  const [moverMode, setMoverMode] = useState<"gainers" | "decliners">("gainers");
  const [promptIndex, setPromptIndex] = useState(0);
  const [sectionsOpen, setSectionsOpen] = useState(false);
  const sectionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setPromptIndex((prev) => (prev + 1) % LIVE_WORKBENCH_PROMPTS.length);
    }, 3400);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (
        sectionsRef.current &&
        !sectionsRef.current.contains(e.target as Node)
      ) {
        setSectionsOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSectionsOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onKey);
    };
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

  const veraQuery = useQuery<{
    success: boolean;
    data: VeraIntelligenceSnapshot;
  }>({
    queryKey: ["overview-vera-pulse"],
    queryFn: async () => {
      const res = await fetch("/api/vera/intelligence");
      return res.json();
    },
    staleTime: 60 * 1000,
  });

  const overview = overviewQuery.data?.data;
  const vera = veraQuery.data?.data;
  const activePrompt =
    LIVE_WORKBENCH_PROMPTS[promptIndex] ?? LIVE_WORKBENCH_PROMPTS[0]!;

  const filteredHighlights = (overview?.highlights ?? []).filter((asset) => {
    if (filter === "gainers") return (asset.percentChange24h ?? 0) >= 0;
    if (filter === "decliners") return (asset.percentChange24h ?? 0) < 0;
    return true;
  });

  const activeMovers =
    moverMode === "gainers"
      ? (overview?.topGainers ?? [])
      : (overview?.topLosers ?? []);

  const topVeraSignal =
    vera?.topOpportunities[0] ??
    vera?.accumulationSignals[0] ??
    vera?.sectorOutperformers[0] ??
    null;

  return (
    <div className="pb-12">
      {/* Centered Editorial Hero — AVT centered with Ask · Verify · Trust, animated vertical dots & crisp 3D buttons */}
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

          {/* Animated Vertical-Moving White Dots + Razor-Sharp 3D Buttons */}
          <div className="relative pt-7 pb-9 flex flex-wrap items-center justify-center gap-3.5">
            <AnimatedDotField />
            <Link
              href="/research"
              className="btn-3d-primary relative z-10 px-7 py-3 text-[14px]"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Ask AVT
            </Link>
            <Link
              href="/vera"
              className="btn-3d-secondary relative z-10 px-6 py-3 text-[14px]"
            >
              <Radar className="h-4 w-4" aria-hidden="true" />
              Meet VERA
            </Link>
          </div>
        </div>
      </section>

      {/* Filter & Site Subsections Bar ("All ▾" opens full site subsections menu) */}
      <section className="wrap space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* All ▾ Subsections Dropdown */}
            <div className="relative" ref={sectionsRef}>
              <button
                type="button"
                onClick={() => setSectionsOpen((prev) => !prev)}
                aria-expanded={sectionsOpen}
                aria-haspopup="menu"
                className="btn-3d-secondary !min-h-0 px-4 py-1.5 text-[13px]"
              >
                <span>All</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-150 ${
                    sectionsOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>

              {sectionsOpen && (
                <div
                  role="menu"
                  className="absolute left-0 mt-2 w-72 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] shadow-2xl p-2 space-y-1 z-40"
                >
                  <p className="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)] m-0">
                    AVT Workspace Sections
                  </p>
                  {SITE_SUBSECTIONS.map(({ label, desc, href, icon: Icon }) => (
                    <Link
                      key={href}
                      href={href}
                      role="menuitem"
                      onClick={() => {
                        setSectionsOpen(false);
                        if (href === "/") setFilter("all");
                      }}
                      className="flex items-start gap-3 rounded-[12px] px-2.5 py-2 hover:bg-[var(--surface-elevated)] transition-colors"
                    >
                      <span className="h-8 w-8 rounded-[10px] border border-[var(--border)] bg-[var(--surface-elevated)] inline-flex items-center justify-center text-[var(--ink)] shrink-0 mt-0.5">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[13px] font-semibold text-[var(--ink)]">
                          {label}
                        </span>
                        <span className="block text-[11.5px] text-[var(--muted)] leading-snug">
                          {desc}
                        </span>
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {(
              [
                { id: "all", label: "Top 20" },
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
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              overviewQuery.refetch();
              veraQuery.refetch();
            }}
            aria-label="Refresh live market data"
            className="btn-3d-secondary !min-h-0 px-3.5 py-1.5 text-[12.5px]"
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
              {/* Card 1 (Top-Left): Global Market Top 20 Crypto Bubbles with Real Token Logos */}
              <MagicCard className="rounded-[26px]">
                <div className="showcase-stage border-0 bg-transparent !justify-between gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-[16px] font-semibold text-[var(--ink)] m-0 flex items-center gap-2">
                        <CoinMarketCapLogo size={16} />
                        Global Market Bubbles (Top 20)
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
                      Green (+) · Red (−) · Official CMC logos
                    </span>
                    <Link
                      href="/compare"
                      aria-label="Compare major market-cap tokens"
                      className="btn-3d-secondary h-8 w-8 !p-0 !gap-0"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </MagicCard>

              {/* Card 2 (Top-Right): Animated Launch AI Research Workbench with 3D Orb & Token Logos */}
              <MagicCard className="rounded-[26px]">
                <div className="showcase-stage border-0 bg-transparent !justify-between items-center text-center gap-5">
                  <div className="w-full flex items-center justify-between gap-2">
                    <ThinkingLoader
                      phases={WORKBENCH_PHASES}
                      interval={2300}
                      loop
                      size="sm"
                    />
                    <span className="inline-flex items-center gap-1.5 font-mono-num text-[11px] text-[var(--muted)] rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1">
                      <CoinMarketCapLogo size={13} />
                      {overview.dataMode === "LIVE" ? "LIVE CMC" : "DEMO"}
                    </span>
                  </div>

                  {/* Animated 3D Orbital Launch Orb */}
                  <div className="relative flex flex-col items-center justify-center py-4">
                    <div className="relative flex items-center justify-center">
                      <span
                        aria-hidden="true"
                        className="avt-radar-ring pointer-events-none absolute h-24 w-24 rounded-full border border-[var(--ink)]/25"
                      />
                      <span
                        aria-hidden="true"
                        className="avt-radar-ring-delayed pointer-events-none absolute h-24 w-24 rounded-full border border-[var(--ink)]/20"
                      />
                      <Link
                        href="/research"
                        aria-label="Launch AVT AI Research Workbench"
                        className="btn-3d-primary group/orb relative z-10 h-16 w-16 !p-0 ring-[10px] ring-[var(--surface-elevated)]"
                      >
                        <ArrowUpRight className="h-6 w-6 transition-transform duration-200 group-hover/orb:translate-x-0.5 group-hover/orb:-translate-y-0.5" />
                      </Link>
                    </div>

                    <div className="mt-6 space-y-1">
                      <p className="font-display text-[18px] font-semibold text-[var(--ink)] m-0">
                        AI Research Workbench
                      </p>
                      <p className="text-[12.5px] text-[var(--muted)] m-0">
                        Click a live prompt or ask VERA + Gemini directly
                      </p>
                    </div>
                  </div>

                  {/* Animated Live Cycling Prompt Bar + Token-Logo Quick Chips */}
                  <div className="w-full space-y-2.5">
                    <Link
                      href={`/research?q=${encodeURIComponent(activePrompt)}`}
                      className="group/prompt flex items-center justify-between gap-3 w-full rounded-[16px] border border-[var(--border)] bg-[var(--surface-elevated)]/90 hover:border-[var(--muted)] px-3.5 py-2.5 text-left transition-all"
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
                      <span className="btn-3d-primary h-7 w-7 !p-0 shrink-0">
                        <Play className="h-3 w-3 fill-current" />
                      </span>
                    </Link>

                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      {[
                        {
                          label: "BTC vs ETH",
                          cmcId: 1,
                          symbol: "BTC",
                          q: "Compare BTC and ETH over the last 30 days. Which performed better?",
                        },
                        {
                          label: "HYPE 30d",
                          cmcId: 32196,
                          symbol: "HYPE",
                          q: "Analyze Hyperliquid (HYPE) over the last 30 days including returns and volume.",
                        },
                        {
                          label: "SOL Anomalies",
                          cmcId: 5426,
                          symbol: "SOL",
                          q: "Compare BTC, ETH, and SOL over the last 90 days and flag statistical volume anomalies.",
                        },
                      ].map((chip) => (
                        <Link
                          key={chip.label}
                          href={`/research?q=${encodeURIComponent(chip.q)}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-soft)] bg-[var(--surface-elevated)]/70 hover:bg-[var(--surface-hover)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--muted-dark)] hover:text-[var(--ink)] transition-colors"
                        >
                          <TokenLogo
                            cmcId={chip.cmcId}
                            symbol={chip.symbol}
                            size={15}
                          />
                          {chip.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              </MagicCard>

              {/* Card 3 (Bottom-Left): Top 5 Movers · 24h Pumps & Dumps with Real Token Logos */}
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
                            ? "Top 5 pumped most across top 100 assets"
                            : "Top 5 dumped most across top 100 assets"}
                        </p>
                      </div>
                    </div>

                    <div className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-elevated)] border border-[var(--border)] p-0.5">
                      <button
                        type="button"
                        onClick={() => setMoverMode("gainers")}
                        className={`rounded-full px-3 py-1 text-[12px] font-semibold border-0 cursor-pointer transition-colors ${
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
                        className={`rounded-full px-3 py-1 text-[12px] font-semibold border-0 cursor-pointer transition-colors ${
                          moverMode === "decliners"
                            ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)]"
                            : "bg-transparent text-[var(--muted)] hover:text-[var(--ink)]"
                        }`}
                      >
                        Top 5 Dumps
                      </button>
                    </div>
                  </div>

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
                              <span className="font-mono-num text-[11px] font-semibold text-[var(--muted)] w-5 text-center shrink-0">
                                #{idx + 1}
                              </span>
                              <TokenLogo
                                cmcId={asset.cmcId}
                                symbol={asset.symbol}
                                size={24}
                              />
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

              {/* Card 4 (Bottom-Right): VERA Sector Rotation & Anomaly Pulse (Upgraded replacement for Evidence Ledger card) */}
              <MagicCard className="rounded-[26px]">
                <div className="showcase-stage border-0 bg-transparent !justify-between gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="h-8 w-8 rounded-[10px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] inline-flex items-center justify-center shrink-0">
                        <Radar className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div>
                        <h2 className="font-display text-[16px] font-semibold text-[var(--ink)] m-0">
                          VERA Sector Rotation Pulse
                        </h2>
                        <p className="text-[11.5px] text-[var(--muted)] m-0">
                          {vera
                            ? `${vera.marketRegime.label} · ${vera.marketRegime.breadth24hPct}% 24h breadth`
                            : "7-factor capital flow & anomaly engine"}
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1 font-mono-num text-[11px] font-semibold text-[var(--ink)]">
                      7-Factor
                    </span>
                  </div>

                  {/* Top 3 Capital-Gaining Sectors with Live Scores & Breadth Regime */}
                  <div className="showcase-inner !p-3.5 space-y-3">
                    {vera?.sectors.slice(0, 3).map((sec) => {
                      const reg = REGIME_BADGE[sec.regime];
                      return (
                        <div key={sec.id} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-[12.5px]">
                            <span className="font-semibold text-[var(--ink)] truncate">
                              {sec.name}
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${reg.cls}`}
                              >
                                {reg.label}
                              </span>
                              <span className="font-mono-num font-bold text-[var(--ink)] w-9 text-right">
                                {sec.compositeScore}
                              </span>
                            </div>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[var(--surface)] overflow-hidden border border-[var(--border-soft)]">
                            <div
                              className="h-full rounded-full bg-[var(--ink)] transition-all"
                              style={{
                                width: `${Math.min(100, Math.max(8, sec.compositeScore))}%`,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}

                    {/* Top Flagged Signal Spotlight with Official Token Logo */}
                    {topVeraSignal && (
                      <Link
                        href={`/assets/${topVeraSignal.cmcId}`}
                        className="mt-2 flex items-center justify-between gap-2.5 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-hover)]/50 p-2.5 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <TokenLogo
                            cmcId={topVeraSignal.cmcId}
                            symbol={topVeraSignal.symbol}
                            size={24}
                          />
                          <div className="min-w-0">
                            <p className="text-[12px] font-semibold text-[var(--ink)] truncate m-0">
                              VERA Flag · {topVeraSignal.symbol} ({topVeraSignal.sectorName})
                            </p>
                            <p className="text-[11px] text-[var(--muted)] truncate m-0">
                              {topVeraSignal.headline}
                            </p>
                          </div>
                        </div>
                        <span className="rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 font-mono-num text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 shrink-0">
                          {topVeraSignal.evidenceScore}/100
                        </span>
                      </Link>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-0.5 text-[13px] font-medium">
                    <Link002 href="/vera" className="w-fit text-[var(--ink)]">
                      Open VERA Intelligence
                    </Link002>
                    <Link
                      href="/vera"
                      aria-label="Open VERA Intelligence Console"
                      className="btn-3d-primary h-8 w-8 !p-0"
                    >
                      <ArrowUpRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              </MagicCard>
            </section>

            {/* Live Market Highlights Table (Top 20 with Official CoinMarketCap Token Logos) */}
            <MagicCard className="rounded-[26px]">
              <div className="px-6 py-4 border-b border-[var(--border-soft)] flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-[16px] font-semibold text-[var(--ink)] m-0 flex items-center gap-2">
                  <CoinMarketCapLogo size={16} />
                  Live market highlights — Top {filteredHighlights.length} (USD)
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
                            className="inline-flex items-center gap-2.5 group"
                          >
                            <TokenLogo
                              cmcId={a.cmcId}
                              symbol={a.symbol}
                              size={24}
                            />
                            <span>
                              <span className="font-medium text-[var(--ink)] group-hover:underline">
                                {a.name}
                              </span>{" "}
                              <span className="font-mono-num text-[12px] text-[var(--muted)]">
                                {a.symbol} #{a.cmcId}
                              </span>
                            </span>
                          </Link>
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
