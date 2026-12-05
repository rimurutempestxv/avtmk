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
import type { MarketOverviewPayload } from "@/src/modules/market/service";
import type { AssetSearchResult } from "@/src/modules/assets/resolver";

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
    <div className="space-y-6">
      <section className="rounded-lg border border-slate-800 bg-[#111827] p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-xs font-mono uppercase tracking-wider text-sky-400">
                Market Overview
              </span>
              {overview && <DataModeBadge mode={overview.dataMode} />}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-100">
              Verity Markets Research Engine
            </h1>
            <p className="text-sm text-slate-400 max-w-2xl">
              Every numerical figure is traceable to a CoinMarketCap endpoint,
              resolved by stable CMC ID, and calculated deterministically on the
              backend.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/research"
              className="inline-flex items-center gap-2 rounded-md bg-sky-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-sky-400 transition-colors"
            >
              Ask AI Research
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/compare"
              className="inline-flex items-center gap-2 rounded-md border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800 transition-colors"
            >
              Compare Assets
            </Link>
          </div>
        </div>

        {/* Asset Resolver Search Bar */}
        <div className="mt-5 relative max-w-xl">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Resolve asset by ticker, name, or CMC ID (try BTC, ETH, or SUI for disambiguation)..."
              className="w-full rounded-md border border-slate-700 bg-[#0b1120] pl-9 pr-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>

          {searchTerm.trim().length > 0 && searchQuery.data?.data && (
            <div className="mt-2 rounded-md border border-slate-700 bg-[#0b1120] p-3 space-y-2 shadow-xl">
              {searchQuery.data.data.ambiguous && (
                <div className="flex items-start gap-2 rounded border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
                  <span>
                    Ticker <strong>{searchTerm.toUpperCase()}</strong> matches
                    multiple CoinMarketCap assets. Select the intended CMC ID
                    below.
                  </span>
                </div>
              )}

              {searchQuery.data.data.candidates.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No matching CoinMarketCap assets found.
                </p>
              ) : (
                <div className="divide-y divide-slate-800">
                  {searchQuery.data.data.candidates.map((c) => (
                    <Link
                      key={c.cmcId}
                      href={`/assets/${c.cmcId}`}
                      className="flex items-center justify-between py-2 px-1.5 hover:bg-slate-800/60 rounded text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-100">
                          {c.name}
                        </span>
                        <span className="font-mono text-slate-400">
                          {c.symbol}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 font-mono text-[11px] text-slate-400">
                        <span>Rank #{c.rank ?? "—"}</span>
                        <span className="text-sky-400">CMC #{c.cmcId}</span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {overviewQuery.isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-28 rounded-lg border border-slate-800 bg-[#111827] animate-pulse"
            />
          ))}
        </div>
      )}

      {overviewQuery.isError && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {(overviewQuery.error as Error).message}
        </div>
      )}

      {overview && (
        <>
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-lg border border-slate-800 bg-[#111827] p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Global Market Cap (USD)</span>
                <span className="font-mono text-[10px] text-emerald-400">
                  {formatPct(overview.global.totalMarketCapChange24h)}
                </span>
              </div>
              <p className="text-2xl font-mono font-semibold text-slate-100">
                {formatUsdCompact(overview.global.totalMarketCapUsd)}
              </p>
              <p className="text-[11px] font-mono text-slate-500">
                Source TS: {formatIsoShort(overview.global.quoteTimestamp)}
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#111827] p-4 space-y-1.5">
              <span className="text-xs text-slate-400">
                24h Global Volume (USD)
              </span>
              <p className="text-2xl font-mono font-semibold text-slate-100">
                {formatUsdCompact(overview.global.totalVolume24hUsd)}
              </p>
              <p className="text-[11px] font-mono text-slate-500">
                Retrieved: {formatIsoShort(overview.global.retrievedAt)}
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#111827] p-4 space-y-1.5">
              <span className="text-xs text-slate-400">BTC Dominance</span>
              <p className="text-2xl font-mono font-semibold text-sky-300">
                {overview.global.btcDominance !== null
                  ? `${overview.global.btcDominance.toFixed(2)}%`
                  : "—"}
              </p>
              <p className="text-[11px] font-mono text-slate-500">
                ETH Dominance:{" "}
                {overview.global.ethDominance !== null
                  ? `${overview.global.ethDominance.toFixed(2)}%`
                  : "—"}
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#111827] p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Active Assets Tracked</span>
                <button
                  type="button"
                  onClick={() => overviewQuery.refetch()}
                  className="text-slate-400 hover:text-sky-400"
                  title="Refresh market data"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="text-2xl font-mono font-semibold text-slate-100">
                {overview.global.activeCryptocurrencies?.toLocaleString() ?? "—"}
              </p>
              <p className="text-[11px] font-mono text-slate-500">
                Endpoint: {overview.meta.global.endpoint}
              </p>
            </div>
          </section>

          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-lg border border-slate-800 bg-[#111827] p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                <TrendingUp className="h-4 w-4" />
                Top 24h Gainers (Sample)
              </div>
              <div className="divide-y divide-slate-800/80">
                {overview.topGainers.map((asset) => (
                  <Link
                    key={asset.cmcId}
                    href={`/assets/${asset.cmcId}`}
                    className="flex items-center justify-between py-2 text-xs hover:bg-slate-800/40 px-2 rounded"
                  >
                    <div>
                      <span className="font-medium text-slate-100">
                        {asset.name}
                      </span>{" "}
                      <span className="font-mono text-slate-400">
                        {asset.symbol}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 font-mono">
                      <span className="text-slate-200">
                        {formatUsdCompact(asset.priceUsd)}
                      </span>
                      <span className="text-emerald-400 w-16 text-right">
                        {formatPct(asset.percentChange24h)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#111827] p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-400">
                <TrendingDown className="h-4 w-4" />
                Top 24h Decliners (Sample)
              </div>
              <div className="divide-y divide-slate-800/80">
                {overview.topLosers.map((asset) => (
                  <Link
                    key={asset.cmcId}
                    href={`/assets/${asset.cmcId}`}
                    className="flex items-center justify-between py-2 text-xs hover:bg-slate-800/40 px-2 rounded"
                  >
                    <div>
                      <span className="font-medium text-slate-100">
                        {asset.name}
                      </span>{" "}
                      <span className="font-mono text-slate-400">
                        {asset.symbol}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 font-mono">
                      <span className="text-slate-200">
                        {formatUsdCompact(asset.priceUsd)}
                      </span>
                      <span className="text-rose-400 w-16 text-right">
                        {formatPct(asset.percentChange24h)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </section>

          <section className="rounded-lg border border-slate-800 bg-[#111827] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-100">
                Selected Market Highlights (USD)
              </h2>
              <span className="font-mono text-[11px] text-slate-400">
                Source: CoinMarketCap ({overview.meta.listings.endpoint}) ·{" "}
                {formatIsoShort(overview.meta.listings.sourceTimestamp)}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-[#0b1120] text-slate-400 font-mono text-[11px]">
                  <tr>
                    <th className="py-2.5 px-4">Asset (CMC ID)</th>
                    <th className="py-2.5 px-4 text-right">Price (USD)</th>
                    <th className="py-2.5 px-4 text-right">24h %</th>
                    <th className="py-2.5 px-4 text-right">7d %</th>
                    <th className="py-2.5 px-4 text-right">Market Cap</th>
                    <th className="py-2.5 px-4 text-right">24h Volume</th>
                    <th className="py-2.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono">
                  {overview.highlights.map((a) => (
                    <tr
                      key={a.cmcId}
                      className="hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-4 font-sans">
                        <Link
                          href={`/assets/${a.cmcId}`}
                          className="font-medium text-slate-100 hover:text-sky-300"
                        >
                          {a.name}
                        </Link>{" "}
                        <span className="font-mono text-slate-400">
                          {a.symbol}
                        </span>
                        <span className="ml-1.5 text-[10px] font-mono text-slate-500">
                          #{a.cmcId}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-100">
                        {formatUsdCompact(a.priceUsd)}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right ${
                          (a.percentChange24h ?? 0) >= 0
                            ? "text-emerald-400"
                            : "text-rose-400"
                        }`}
                      >
                        {formatPct(a.percentChange24h)}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right ${
                          (a.percentChange7d ?? 0) >= 0
                            ? "text-emerald-400"
                            : "text-rose-400"
                        }`}
                      >
                        {formatPct(a.percentChange7d)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-300">
                        {formatUsdCompact(a.marketCapUsd)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-300">
                        {formatUsdCompact(a.volume24hUsd)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-sans">
                        <Link
                          href={`/research?q=${encodeURIComponent(`Analyze ${a.symbol} over the last 30 days including returns and volume.`)}`}
                          className="text-sky-400 hover:text-sky-300 text-xs"
                        >
                          Research →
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
  );
}
