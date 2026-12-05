"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  Search,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  formatIsoShort,
  formatPct,
  formatUsdCompact,
} from "@/components/ui/format";
import { DataModeBadge } from "@/components/ui/status-badges";
import type { AssetSearchResult } from "@/src/modules/assets/resolver";
import type { MarketOverviewPayload } from "@/src/modules/market/service";

export default function OverviewPage() {
  const [searchTerm, setSearchTerm] = useState("");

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

  const searchQuery = useQuery<{ success: boolean; data: AssetSearchResult }>({
    queryKey: ["asset-search", searchTerm],
    enabled: searchTerm.trim().length >= 1,
    queryFn: async () => {
      const res = await fetch(
        `/api/assets/search?q=${encodeURIComponent(searchTerm.trim())}&limit=6`
      );
      return res.json();
    },
  });

  const overview = overviewQuery.data?.data;

  return (
    <div>
      {/* Screen 1: Asymmetric 12-column hero with live product workbench */}
      <section
        aria-labelledby="hero-heading"
        className="min-h-[calc(100svh-var(--nav-h))] flex items-center py-12 lg:py-16 border-b border-[var(--p-line)]"
      >
        <div className="vm-wrap grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left column (span-5): category-first H1, hard live fact, two actions */}
          <div className="lg:col-span-5 space-y-6 lg:pt-4">
            <div className="vm-enter-1 space-y-4">
              {overview && <DataModeBadge mode={overview.dataMode} />}
              <h1
                id="hero-heading"
                className="font-display text-[38px] sm:text-[52px] lg:text-[58px] leading-[1.04] tracking-[-0.04em] text-[var(--p-ink)] m-0"
              >
                Crypto market research backed by source evidence
              </h1>
            </div>

            <p className="vm-enter-2 text-[18px] leading-[1.55] text-[var(--p-muted)] max-w-[46ch] m-0">
              Ask a market question in plain language. Every return, spread, and
              z-score runs in backend decimal code and links to a timestamped
              CoinMarketCap record.
            </p>

            {/* Hard live fact on first screen */}
            <div className="vm-enter-2 pt-2 border-t border-[var(--p-line)] grid grid-cols-2 gap-4">
              <div>
                <p className="text-[13px] font-medium text-[var(--p-muted)] m-0">
                  Global market cap
                </p>
                <p className="font-mono-num text-[22px] text-[var(--p-ink)] mt-0.5 m-0">
                  {overview
                    ? formatUsdCompact(overview.global.totalMarketCapUsd)
                    : "Loading…"}
                </p>
              </div>
              <div>
                <p className="text-[13px] font-medium text-[var(--p-muted)] m-0">
                  BTC dominance
                </p>
                <p className="font-mono-num text-[22px] text-[var(--p-accent)] mt-0.5 m-0">
                  {overview?.global.btcDominance !== null &&
                  overview?.global.btcDominance !== undefined
                    ? `${overview.global.btcDominance.toFixed(2)}%`
                    : "—"}
                </p>
              </div>
            </div>

            <div className="vm-enter-3 flex flex-col sm:flex-row gap-3 pt-2">
              <Link href="/research" className="vm-btn vm-btn-primary">
                Run research
                <ArrowRight className="h-4 w-4 m-arrow" aria-hidden="true" />
              </Link>
              <Link href="/compare" className="vm-btn vm-btn-secondary">
                Compare assets
              </Link>
            </div>
          </div>

          {/* Right column (span-7): Live interactive Verity product frame */}
          <div className="lg:col-span-7 vm-enter-media">
            <div className="vm-panel vm-stage-grid p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-[var(--p-line)]">
                <div>
                  <h2 className="font-display text-[18px] text-[var(--p-ink)] m-0">
                    Asset identity resolver
                  </h2>
                  <p className="text-[13px] text-[var(--p-muted)] m-0 mt-0.5">
                    Tickers are never trusted blindly — resolve to stable
                    CoinMarketCap IDs first.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => overviewQuery.refetch()}
                  className="vm-btn vm-btn-secondary !min-h-[36px] !px-3 text-[13px]"
                  aria-label="Refresh live CoinMarketCap data"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Refresh
                </button>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="asset-resolver-input"
                  className="block text-[14px] font-medium text-[var(--p-ink)]"
                >
                  Search by ticker, asset name, or numeric CMC ID
                </label>
                <div className="relative">
                  <Search
                    className="h-4 w-4 text-[var(--p-muted)] absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id="asset-resolver-input"
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="BTC, Ethereum, SOL, or 1027"
                    className="vm-input !pl-10"
                  />
                </div>

                {searchTerm.trim().length > 0 && searchQuery.data?.data && (
                  <div className="rounded-[6px] border border-[var(--p-line-strong)] bg-[var(--p-bg)] p-3 space-y-2.5">
                    {searchQuery.data.data.ambiguous && (
                      <div className="flex items-start gap-2 rounded-[4px] border border-[#d4b46a]/45 bg-[#d4b46a]/10 p-2.5 text-[13px] text-[#e3c98a]">
                        <AlertTriangle
                          className="h-4 w-4 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>
                          Symbol <strong>{searchTerm.toUpperCase()}</strong>{" "}
                          matches multiple assets. Choose the exact CMC ID
                          below.
                        </span>
                      </div>
                    )}

                    {searchQuery.data.data.candidates.length === 0 ? (
                      <p className="text-[14px] text-[var(--p-muted)] m-0">
                        No matching CoinMarketCap assets found.
                      </p>
                    ) : (
                      <div className="divide-y divide-[var(--p-line)]">
                        {searchQuery.data.data.candidates.map((c) => (
                          <Link
                            key={c.cmcId}
                            href={`/assets/${c.cmcId}`}
                            className="flex items-center justify-between min-h-[44px] px-2 hover:bg-[var(--p-surface)] rounded-[4px] text-[14px] no-underline"
                          >
                            <div>
                              <span className="font-medium text-[var(--p-ink)]">
                                {c.name}
                              </span>{" "}
                              <span className="font-mono-num text-[var(--p-muted)]">
                                {c.symbol}
                              </span>
                            </div>
                            <div className="flex items-center gap-4 font-mono-num text-[13px] text-[var(--p-muted)]">
                              <span>Rank #{c.rank ?? "—"}</span>
                              <span className="text-[var(--p-accent)]">
                                CMC #{c.cmcId}
                              </span>
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Top 4 live asset rows inside the product frame */}
              <div className="rounded-[6px] border border-[var(--p-line)] bg-[var(--p-bg)] overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[var(--p-line)] flex items-center justify-between text-[13px] text-[var(--p-muted)]">
                  <span>Live quote sample (USD)</span>
                  <span className="font-mono-num">
                    {overview
                      ? formatIsoShort(overview.global.quoteTimestamp)
                      : "Fetching…"}
                  </span>
                </div>

                {overviewQuery.isLoading ? (
                  <div className="p-4 space-y-2.5">
                    {[1, 2, 3, 4].map((n) => (
                      <div
                        key={n}
                        className="h-9 rounded-[4px] bg-[var(--p-surface)] animate-pulse"
                      />
                    ))}
                  </div>
                ) : overviewQuery.isError ? (
                  <p className="p-4 text-[14px] text-[#e5a29c] m-0">
                    {(overviewQuery.error as Error).message}
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--p-line)]">
                    {(overview?.highlights ?? []).slice(0, 4).map((asset) => (
                      <Link
                        key={asset.cmcId}
                        href={`/assets/${asset.cmcId}`}
                        className="flex items-center justify-between px-4 min-h-[48px] text-[14px] hover:bg-[var(--p-surface)] transition-colors no-underline"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="font-medium text-[var(--p-ink)]">
                            {asset.name}
                          </span>
                          <span className="font-mono-num text-[13px] text-[var(--p-muted)]">
                            {asset.symbol} · #{asset.cmcId}
                          </span>
                        </div>
                        <div className="flex items-center gap-5 font-mono-num">
                          <span className="text-[var(--p-ink)]">
                            {formatUsdCompact(asset.priceUsd)}
                          </span>
                          <span
                            className="w-20 text-right"
                            style={{
                              color:
                                (asset.percentChange24h ?? 0) >= 0
                                  ? "var(--p-pos)"
                                  : "var(--p-neg)",
                            }}
                          >
                            {formatPct(asset.percentChange24h)}
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Screen 2: Live market ledger & 24h movers */}
      {overview && (
        <section
          aria-labelledby="market-ledger-heading"
          className="py-20 lg:py-24 border-b border-[var(--p-line)]"
        >
          <div className="vm-wrap space-y-10">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="space-y-2">
                <h2
                  id="market-ledger-heading"
                  className="font-display text-[32px] sm:text-[42px] leading-[1.1] tracking-[-0.035em] text-[var(--p-ink)] m-0"
                >
                  Live market snapshot.{" "}
                  <span className="text-[var(--p-muted)]">
                    Every figure carries its source timestamp.
                  </span>
                </h2>
              </div>
              <p className="font-mono-num text-[13px] text-[var(--p-muted)] m-0">
                Endpoint: {overview.meta.listings.endpoint} · Retrieved{" "}
                {formatIsoShort(overview.meta.listings.retrievedAt)}
              </p>
            </div>

            {/* Four KPI tiles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="vm-panel p-5 space-y-2">
                <p className="text-[13px] font-medium text-[var(--p-muted)] m-0">
                  Total market cap (USD)
                </p>
                <p className="font-mono-num text-[28px] leading-tight text-[var(--p-ink)] m-0">
                  {formatUsdCompact(overview.global.totalMarketCapUsd)}
                </p>
                <p
                  className="font-mono-num text-[13px] m-0"
                  style={{
                    color:
                      (overview.global.totalMarketCapChange24h ?? 0) >= 0
                        ? "var(--p-pos)"
                        : "var(--p-neg)",
                  }}
                >
                  24h: {formatPct(overview.global.totalMarketCapChange24h)}
                </p>
              </div>

              <div className="vm-panel p-5 space-y-2">
                <p className="text-[13px] font-medium text-[var(--p-muted)] m-0">
                  24h global volume (USD)
                </p>
                <p className="font-mono-num text-[28px] leading-tight text-[var(--p-ink)] m-0">
                  {formatUsdCompact(overview.global.totalVolume24hUsd)}
                </p>
                <p className="font-mono-num text-[13px] text-[var(--p-muted)] m-0">
                  {formatIsoShort(overview.global.quoteTimestamp)}
                </p>
              </div>

              <div className="vm-panel p-5 space-y-2">
                <p className="text-[13px] font-medium text-[var(--p-muted)] m-0">
                  Dominance share
                </p>
                <p className="font-mono-num text-[28px] leading-tight text-[var(--p-accent)] m-0">
                  BTC{" "}
                  {overview.global.btcDominance !== null
                    ? `${overview.global.btcDominance.toFixed(2)}%`
                    : "—"}
                </p>
                <p className="font-mono-num text-[13px] text-[var(--p-muted)] m-0">
                  ETH{" "}
                  {overview.global.ethDominance !== null
                    ? `${overview.global.ethDominance.toFixed(2)}%`
                    : "—"}
                </p>
              </div>

              <div className="vm-panel p-5 space-y-2">
                <p className="text-[13px] font-medium text-[var(--p-muted)] m-0">
                  Tracked assets
                </p>
                <p className="font-mono-num text-[28px] leading-tight text-[var(--p-ink)] m-0">
                  {overview.global.activeCryptocurrencies?.toLocaleString() ??
                    "—"}
                </p>
                <p className="font-mono-num text-[13px] text-[var(--p-muted)] m-0">
                  {overview.meta.global.endpoint}
                </p>
              </div>
            </div>

            {/* Full Highlights Table */}
            <div className="vm-panel overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[14px]">
                  <thead>
                    <tr className="border-b border-[var(--p-line)] bg-[var(--p-bg)] text-[13px] text-[var(--p-muted)] font-medium">
                      <th className="py-3.5 px-5">Asset (CMC ID)</th>
                      <th className="py-3.5 px-5 text-right">Price (USD)</th>
                      <th className="py-3.5 px-5 text-right">24h</th>
                      <th className="py-3.5 px-5 text-right">7d</th>
                      <th className="py-3.5 px-5 text-right">Market cap</th>
                      <th className="py-3.5 px-5 text-right">24h volume</th>
                      <th className="py-3.5 px-5 text-right">Research</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--p-line)] font-mono-num">
                    {overview.highlights.map((a) => (
                      <tr
                        key={a.cmcId}
                        className="hover:bg-[var(--p-elevated)] transition-colors"
                      >
                        <td className="py-3.5 px-5 font-sans">
                          <Link
                            href={`/assets/${a.cmcId}`}
                            className="font-medium text-[var(--p-ink)] hover:text-[var(--p-accent)] no-underline"
                          >
                            {a.name}
                          </Link>{" "}
                          <span className="font-mono-num text-[13px] text-[var(--p-muted)]">
                            {a.symbol} #{a.cmcId}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right text-[var(--p-ink)]">
                          {formatUsdCompact(a.priceUsd)}
                        </td>
                        <td
                          className="py-3.5 px-5 text-right"
                          style={{
                            color:
                              (a.percentChange24h ?? 0) >= 0
                                ? "var(--p-pos)"
                                : "var(--p-neg)",
                          }}
                        >
                          {formatPct(a.percentChange24h)}
                        </td>
                        <td
                          className="py-3.5 px-5 text-right"
                          style={{
                            color:
                              (a.percentChange7d ?? 0) >= 0
                                ? "var(--p-pos)"
                                : "var(--p-neg)",
                          }}
                        >
                          {formatPct(a.percentChange7d)}
                        </td>
                        <td className="py-3.5 px-5 text-right text-[var(--p-muted)]">
                          {formatUsdCompact(a.marketCapUsd)}
                        </td>
                        <td className="py-3.5 px-5 text-right text-[var(--p-muted)]">
                          {formatUsdCompact(a.volume24hUsd)}
                        </td>
                        <td className="py-3.5 px-5 text-right font-sans">
                          <Link
                            href={`/research?q=${encodeURIComponent(`Analyze ${a.symbol} over the last 30 days including returns and volume.`)}`}
                            className="vm-link text-[14px]"
                          >
                            Analyze
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 24h Gainers & Decliners */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="vm-panel p-5 space-y-3">
                <div className="flex items-center gap-2 text-[14px] font-medium text-[var(--p-pos)]">
                  <TrendingUp className="h-4 w-4" aria-hidden="true" />
                  Leading 24h gainers in sample
                </div>
                <div className="divide-y divide-[var(--p-line)]">
                  {overview.topGainers.length === 0 ? (
                    <p className="text-[14px] text-[var(--p-muted)] py-2 m-0">
                      No positive 24h movers in the current sample.
                    </p>
                  ) : (
                    overview.topGainers.map((asset) => (
                      <Link
                        key={asset.cmcId}
                        href={`/assets/${asset.cmcId}`}
                        className="flex items-center justify-between min-h-[44px] px-2 hover:bg-[var(--p-elevated)] rounded-[4px] text-[14px] no-underline"
                      >
                        <span className="text-[var(--p-ink)] font-medium">
                          {asset.name}{" "}
                          <span className="font-mono-num text-[13px] text-[var(--p-muted)]">
                            {asset.symbol}
                          </span>
                        </span>
                        <span className="font-mono-num text-[var(--p-pos)]">
                          {formatPct(asset.percentChange24h)}
                        </span>
                      </Link>
                    ))
                  )}
                </div>
              </div>

              <div className="vm-panel p-5 space-y-3">
                <div className="flex items-center gap-2 text-[14px] font-medium text-[var(--p-neg)]">
                  <TrendingDown className="h-4 w-4" aria-hidden="true" />
                  Steepest 24h decliners in sample
                </div>
                <div className="divide-y divide-[var(--p-line)]">
                  {overview.topLosers.length === 0 ? (
                    <p className="text-[14px] text-[var(--p-muted)] py-2 m-0">
                      No negative 24h movers in the current sample.
                    </p>
                  ) : (
                    overview.topLosers.map((asset) => (
                      <Link
                        key={asset.cmcId}
                        href={`/assets/${asset.cmcId}`}
                        className="flex items-center justify-between min-h-[44px] px-2 hover:bg-[var(--p-elevated)] rounded-[4px] text-[14px] no-underline"
                      >
                        <span className="text-[var(--p-ink)] font-medium">
                          {asset.name}{" "}
                          <span className="font-mono-num text-[13px] text-[var(--p-muted)]">
                            {asset.symbol}
                          </span>
                        </span>
                        <span className="font-mono-num text-[var(--p-neg)]">
                          {formatPct(asset.percentChange24h)}
                        </span>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Screen 3: Architectural verification pipeline */}
      <section aria-labelledby="architecture-heading" className="py-20 lg:py-24">
        <div className="vm-wrap space-y-10">
          <div className="max-w-[62ch] space-y-2">
            <h2
              id="architecture-heading"
              className="font-display text-[32px] sm:text-[42px] leading-[1.1] tracking-[-0.035em] text-[var(--p-ink)] m-0"
            >
              Evidence before explanation.{" "}
              <span className="text-[var(--p-muted)]">
                Four stages between question and answer.
              </span>
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                step: "01",
                title: "Resolves CoinMarketCap IDs",
                body: "Maps tickers, names, and slugs against /v1/cryptocurrency/map and flags duplicate symbols before fetching quotes.",
                href: "/compare",
                cta: "Compare assets",
              },
              {
                step: "02",
                title: "Normalises live series",
                body: "Validates provider payloads with Zod, aligns UTC observation dates, and records retrieval and source timestamps.",
                href: "/research",
                cta: "Run research",
              },
              {
                step: "03",
                title: "Computes backend math",
                body: "Calculates returns, relative spreads, volume ratios, and z-scores in decimal.js — never inside LLM prose.",
                href: "/evidence",
                cta: "Inspect ledger",
              },
              {
                step: "04",
                title: "Validates every finding",
                body: "Strips invented evidence IDs and unsupported manipulation claims, then persists the full chain in PostgreSQL.",
                href: "/watchlist",
                cta: "Manage alerts",
              },
            ].map((card) => (
              <Link
                key={card.step}
                href={card.href}
                className="vm-card-link p-6 flex flex-col justify-between gap-6 no-underline"
              >
                <div className="space-y-3">
                  <span className="font-mono-num text-[13px] text-[var(--p-accent)]">
                    Stage {card.step}
                  </span>
                  <h3 className="font-display text-[20px] leading-snug text-[var(--p-ink)] m-0">
                    {card.title}
                  </h3>
                  <p className="text-[15px] leading-relaxed text-[var(--p-muted)] m-0">
                    {card.body}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[var(--p-ink)]">
                  {card.cta}
                  <ArrowRight className="h-3.5 w-3.5 text-[var(--p-accent)]" aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
