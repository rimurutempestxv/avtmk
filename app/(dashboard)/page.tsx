"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  RefreshCw,
  Search,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { VerityGlyph } from "@/components/layout/app-shell";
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
      {/* Template Hero: 60px rounded emblem, 40px tight heading, #777b7e intro, rounded pill buttons */}
      <header className="hero wrap">
        <div className="flex items-center gap-3.5">
          <Link href="/" aria-label="Verity Markets home" className="avatar">
            <VerityGlyph size={28} />
          </Link>
          {overview && <DataModeBadge mode={overview.dataMode} />}
        </div>

        <h1>Verity Markets</h1>
        <p className="intro">
          Evidence-backed crypto market research powered by CoinMarketCap IDs,
          Gemini tool calling, and reproducible backend decimal.js arithmetic.
        </p>

        <div className="actions">
          <Link className="button primary" href="/research">
            Run AI research
          </Link>
          <Link className="button" href="/compare">
            Compare assets
          </Link>
          <button
            type="button"
            className="button"
            onClick={() => overviewQuery.refetch()}
            aria-label="Refresh live market data"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        </div>

        {/* Inline CMC ID Asset Resolver */}
        <div className="mt-7 max-w-lg relative">
          <label
            htmlFor="asset-resolver-input"
            className="block text-[13px] font-medium text-[#55545c] mb-1.5"
          >
            Resolve asset by ticker, name, or CMC ID
          </label>
          <div className="relative">
            <Search
              className="h-4 w-4 text-[#777b7e] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="asset-resolver-input"
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="BTC, Ethereum, SOL, or 1027…"
              className="tpl-input !pl-10 !bg-white"
            />
          </div>

          {searchTerm.trim().length > 0 && searchQuery.data?.data && (
            <div className="mt-2 card-surface p-3 space-y-2 shadow-lg">
              {searchQuery.data.data.ambiguous && (
                <div className="flex items-start gap-2 rounded-[12px] border border-[#f3d9a8] bg-[#fef7ea] p-2.5 text-[13px] text-[#94580a]">
                  <AlertTriangle
                    className="h-4 w-4 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>
                    Symbol <strong>{searchTerm.toUpperCase()}</strong> matches
                    multiple CoinMarketCap assets. Select the intended CMC ID.
                  </span>
                </div>
              )}

              {searchQuery.data.data.candidates.length === 0 ? (
                <p className="text-[13px] text-[#777b7e] px-2 py-1 m-0">
                  No matching CoinMarketCap assets found.
                </p>
              ) : (
                <div className="divide-y divide-[#f0f1f3]">
                  {searchQuery.data.data.candidates.map((c) => (
                    <Link
                      key={c.cmcId}
                      href={`/assets/${c.cmcId}`}
                      className="flex items-center justify-between py-2.5 px-2 hover:bg-[#fafafa] rounded-[12px] text-[14px]"
                    >
                      <span>
                        <span className="font-medium text-[#06121a]">
                          {c.name}
                        </span>{" "}
                        <span className="font-mono-num text-[13px] text-[#777b7e]">
                          {c.symbol}
                        </span>
                      </span>
                      <span className="font-mono-num text-[12px] text-[#1475aa]">
                        Rank #{c.rank ?? "—"} · CMC #{c.cmcId}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      <div className="wrap space-y-6">
        {overviewQuery.isLoading && (
          <div className="gallery">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="card-surface h-40 animate-pulse bg-white/80"
              />
            ))}
          </div>
        )}

        {overviewQuery.isError && (
          <div
            role="alert"
            className="rounded-[20px] border border-[#f4c6cc] bg-[#fdf1f2] p-5 text-[14px] text-[#a82d3d]"
          >
            {(overviewQuery.error as Error).message}
          </div>
        )}

        {overview && (
          <>
            {/* Template 3-Column Bento Gallery */}
            <section className="gallery" aria-label="Global market metrics">
              <div className="card-surface p-6 space-y-2">
                <p className="text-[13px] text-[#777b7e] m-0">
                  Global market cap (USD)
                </p>
                <p className="font-mono-num text-[30px] font-medium tracking-[-0.8px] text-[#06121a] m-0">
                  {formatUsdCompact(overview.global.totalMarketCapUsd)}
                </p>
                <p className="font-mono-num text-[13px] m-0 flex items-center justify-between pt-2 border-t border-[#f0f1f3]">
                  <span
                    style={{
                      color:
                        (overview.global.totalMarketCapChange24h ?? 0) >= 0
                          ? "var(--pos)"
                          : "var(--neg)",
                    }}
                  >
                    24h {formatPct(overview.global.totalMarketCapChange24h)}
                  </span>
                  <span className="text-[#777b7e]">
                    {formatIsoShort(overview.global.quoteTimestamp)}
                  </span>
                </p>
              </div>

              <div className="card-surface p-6 space-y-2">
                <p className="text-[13px] text-[#777b7e] m-0">
                  24h global volume (USD)
                </p>
                <p className="font-mono-num text-[30px] font-medium tracking-[-0.8px] text-[#06121a] m-0">
                  {formatUsdCompact(overview.global.totalVolume24hUsd)}
                </p>
                <p className="font-mono-num text-[13px] text-[#777b7e] m-0 flex items-center justify-between pt-2 border-t border-[#f0f1f3]">
                  <span>
                    {overview.global.activeCryptocurrencies?.toLocaleString() ??
                      "—"}{" "}
                    active assets
                  </span>
                  <span>{overview.meta.global.endpoint}</span>
                </p>
              </div>

              <div className="card-surface p-6 space-y-2">
                <p className="text-[13px] text-[#777b7e] m-0">
                  Market dominance
                </p>
                <p className="font-mono-num text-[30px] font-medium tracking-[-0.8px] text-[#06121a] m-0">
                  BTC{" "}
                  {overview.global.btcDominance !== null
                    ? `${overview.global.btcDominance.toFixed(2)}%`
                    : "—"}
                </p>
                <p className="font-mono-num text-[13px] text-[#777b7e] m-0 flex items-center justify-between pt-2 border-t border-[#f0f1f3]">
                  <span>
                    ETH{" "}
                    {overview.global.ethDominance !== null
                      ? `${overview.global.ethDominance.toFixed(2)}%`
                      : "—"}
                  </span>
                  <span>CoinMarketCap</span>
                </p>
              </div>
            </section>

            {/* 3-column Workflow Showcase Cards */}
            <section className="gallery" aria-label="Core research workflows">
              <Link href="/research" className="card-linked p-6 space-y-2.5 block">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-mono-num text-[#1475aa]">
                    01 · AI research
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-[#777b7e]" />
                </div>
                <h2 className="text-[18px] font-medium tracking-[-0.3px] text-[#06121a] m-0">
                  Ask market questions
                </h2>
                <p className="text-[14px] leading-[21px] text-[#777b7e] m-0">
                  Gemini selects approved CMC tools, backend code computes
                  decimal.js returns, and every finding links to evidence IDs.
                </p>
              </Link>

              <Link href="/compare" className="card-linked p-6 space-y-2.5 block">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-mono-num text-[#1475aa]">
                    02 · Asset comparison
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-[#777b7e]" />
                </div>
                <h2 className="text-[18px] font-medium tracking-[-0.3px] text-[#06121a] m-0">
                  Aligned performance spreads
                </h2>
                <p className="text-[14px] leading-[21px] text-[#777b7e] m-0">
                  Compare 2–5 CMC IDs across UTC-aligned daily windows with
                  rebased charts, volume z-scores, and disclosed data gaps.
                </p>
              </Link>

              <Link href="/evidence" className="card-linked p-6 space-y-2.5 block">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-mono-num text-[#1475aa]">
                    03 · Evidence ledger
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-[#777b7e]" />
                </div>
                <h2 className="text-[18px] font-medium tracking-[-0.3px] text-[#06121a] m-0">
                  Inspect persisted provenance
                </h2>
                <p className="text-[14px] leading-[21px] text-[#777b7e] m-0">
                  Audit every saved PostgreSQL finding alongside its CMC
                  endpoint, timestamps, formula, and normalised JSON snapshot.
                </p>
              </Link>
            </section>

            {/* 24h Gainers & Decliners */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="card-surface p-6 space-y-3">
                <div className="flex items-center gap-2 text-[14px] font-medium text-[#0f8a5f]">
                  <TrendingUp className="h-4 w-4" aria-hidden="true" />
                  Leading 24h gainers
                </div>
                <div className="divide-y divide-[#f0f1f3]">
                  {overview.topGainers.length === 0 ? (
                    <p className="text-[14px] text-[#777b7e] py-2 m-0">
                      No positive 24h movers in the current sample.
                    </p>
                  ) : (
                    overview.topGainers.map((asset) => (
                      <Link
                        key={asset.cmcId}
                        href={`/assets/${asset.cmcId}`}
                        className="flex items-center justify-between py-2.5 px-2 hover:bg-[#fafafa] rounded-[12px] text-[14px]"
                      >
                        <span className="font-medium text-[#06121a]">
                          {asset.name}{" "}
                          <span className="font-mono-num text-[12px] text-[#777b7e]">
                            {asset.symbol}
                          </span>
                        </span>
                        <span className="font-mono-num text-[#0f8a5f]">
                          {formatPct(asset.percentChange24h)}
                        </span>
                      </Link>
                    ))
                  )}
                </div>
              </div>

              <div className="card-surface p-6 space-y-3">
                <div className="flex items-center gap-2 text-[14px] font-medium text-[#c94a5a]">
                  <TrendingDown className="h-4 w-4" aria-hidden="true" />
                  Steepest 24h decliners
                </div>
                <div className="divide-y divide-[#f0f1f3]">
                  {overview.topLosers.length === 0 ? (
                    <p className="text-[14px] text-[#777b7e] py-2 m-0">
                      No negative 24h movers in the current sample.
                    </p>
                  ) : (
                    overview.topLosers.map((asset) => (
                      <Link
                        key={asset.cmcId}
                        href={`/assets/${asset.cmcId}`}
                        className="flex items-center justify-between py-2.5 px-2 hover:bg-[#fafafa] rounded-[12px] text-[14px]"
                      >
                        <span className="font-medium text-[#06121a]">
                          {asset.name}{" "}
                          <span className="font-mono-num text-[12px] text-[#777b7e]">
                            {asset.symbol}
                          </span>
                        </span>
                        <span className="font-mono-num text-[#c94a5a]">
                          {formatPct(asset.percentChange24h)}
                        </span>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            </section>

            {/* Live Market Highlights Table */}
            <section className="card-surface overflow-hidden">
              <div className="px-6 py-4 border-b border-[#eaecef] flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[16px] font-medium text-[#06121a] m-0">
                  Live market highlights (USD)
                </h2>
                <span className="font-mono-num text-[12px] text-[#777b7e]">
                  {overview.meta.listings.endpoint} ·{" "}
                  {formatIsoShort(overview.meta.listings.retrievedAt)}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[14px]">
                  <thead>
                    <tr className="border-b border-[#eaecef] bg-[#fafafa] text-[12px] text-[#777b7e] font-medium">
                      <th className="py-3 px-6">Asset (CMC ID)</th>
                      <th className="py-3 px-4 text-right">Price (USD)</th>
                      <th className="py-3 px-4 text-right">24h</th>
                      <th className="py-3 px-4 text-right">7d</th>
                      <th className="py-3 px-4 text-right">Market cap</th>
                      <th className="py-3 px-4 text-right">24h volume</th>
                      <th className="py-3 px-6 text-right">Research</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0f1f3] font-mono-num">
                    {overview.highlights.map((a) => (
                      <tr
                        key={a.cmcId}
                        className="hover:bg-[#fafafa] transition-colors"
                      >
                        <td className="py-3.5 px-6 font-sans">
                          <Link
                            href={`/assets/${a.cmcId}`}
                            className="font-medium text-[#06121a] hover:text-[#1475aa]"
                          >
                            {a.name}
                          </Link>{" "}
                          <span className="font-mono-num text-[12px] text-[#777b7e]">
                            {a.symbol} #{a.cmcId}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right text-[#06121a]">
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
                        <td className="py-3.5 px-4 text-right text-[#62666a]">
                          {formatUsdCompact(a.marketCapUsd)}
                        </td>
                        <td className="py-3.5 px-4 text-right text-[#62666a]">
                          {formatUsdCompact(a.volume24hUsd)}
                        </td>
                        <td className="py-3.5 px-6 text-right font-sans">
                          <Link
                            href={`/research?q=${encodeURIComponent(`Analyze ${a.symbol} over the last 30 days including returns and volume.`)}`}
                            className="text-[13px] font-medium text-[#1475aa] hover:underline"
                          >
                            Analyze
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
