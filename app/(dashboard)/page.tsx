"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import {
  ArrowUpRight,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { VerityGlyph } from "@/components/layout/app-shell";
import {
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  formatIsoShort,
  formatPct,
  formatUsdCompact,
} from "@/components/ui/format";
import { MagicCard } from "@/components/ui/magic-card";
import { DataModeBadge } from "@/components/ui/status-badges";
import type { MarketOverviewPayload } from "@/src/modules/market/service";

export default function OverviewPage() {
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

  const overview = overviewQuery.data?.data;

  return (
    <div>
      <header className="hero wrap">
        <div className="flex items-center gap-3 flex-wrap">
          <Link href="/" aria-label="AVT home" className="avatar">
            <VerityGlyph size={26} />
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-[12px] font-semibold tracking-wide text-[var(--ink)]">
            Ask · Verify · Trust
          </span>
          {overview && <DataModeBadge mode={overview.dataMode} />}
        </div>

        <h1>AVT — Ask · Verify · Trust</h1>
        <p className="intro">
          Ask plain-language crypto market questions, verify every figure
          against timestamped source records, and trust deterministic backend
          calculations.
        </p>

        <div className="actions">
          <Link className="button primary" href="/research">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Ask AVT Research
          </Link>
          <Link className="button" href="/compare">
            Compare assets
          </Link>
          <Link className="button" href="/login">
            Connect EVM / SOL Wallet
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
      </header>

      <div className="wrap space-y-6">
        {overviewQuery.isLoading && (
          <div className="gallery">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="card-surface h-44 animate-pulse"
              />
            ))}
          </div>
        )}

        {overviewQuery.isError && (
          <div
            role="alert"
            className="rounded-[20px] border border-rose-500/30 bg-rose-500/10 p-5 text-[14px] text-rose-700 dark:text-rose-300"
          >
            {(overviewQuery.error as Error).message}
          </div>
        )}

        {overview && (
          <>
            {/* 3-Column KPI MagicCards */}
            <section className="gallery" aria-label="Global market metrics">
              <MagicCard>
                <CardHeader className="p-6 pb-3">
                  <CardDescription>Global market cap (USD)</CardDescription>
                  <p className="font-mono-num text-[30px] font-semibold tracking-[-0.03em] text-[var(--ink)] m-0 pt-1">
                    {formatUsdCompact(overview.global.totalMarketCapUsd)}
                  </p>
                </CardHeader>
                <CardFooter className="px-6 py-3.5 border-t border-[var(--border-soft)] font-mono-num text-[12.5px] justify-between">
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
                  <span className="text-[var(--muted)]">
                    {formatIsoShort(overview.global.quoteTimestamp)}
                  </span>
                </CardFooter>
              </MagicCard>

              <MagicCard>
                <CardHeader className="p-6 pb-3">
                  <CardDescription>24h global volume (USD)</CardDescription>
                  <p className="font-mono-num text-[30px] font-semibold tracking-[-0.03em] text-[var(--ink)] m-0 pt-1">
                    {formatUsdCompact(overview.global.totalVolume24hUsd)}
                  </p>
                </CardHeader>
                <CardFooter className="px-6 py-3.5 border-t border-[var(--border-soft)] font-mono-num text-[12.5px] text-[var(--muted)] justify-between">
                  <span>
                    {overview.global.activeCryptocurrencies?.toLocaleString() ??
                      "—"}{" "}
                    active assets
                  </span>
                  <span className="truncate max-w-[140px]">
                    {overview.meta.global.endpoint}
                  </span>
                </CardFooter>
              </MagicCard>

              <MagicCard>
                <CardHeader className="p-6 pb-3">
                  <CardDescription>Market dominance</CardDescription>
                  <p className="font-mono-num text-[30px] font-semibold tracking-[-0.03em] text-[var(--ink)] m-0 pt-1">
                    BTC{" "}
                    {overview.global.btcDominance !== null
                      ? `${overview.global.btcDominance.toFixed(2)}%`
                      : "—"}
                  </p>
                </CardHeader>
                <CardFooter className="px-6 py-3.5 border-t border-[var(--border-soft)] font-mono-num text-[12.5px] text-[var(--muted)] justify-between">
                  <span>
                    ETH{" "}
                    {overview.global.ethDominance !== null
                      ? `${overview.global.ethDominance.toFixed(2)}%`
                      : "—"}
                  </span>
                  <span>CoinMarketCap</span>
                </CardFooter>
              </MagicCard>
            </section>

            {/* 3-Column AVT Pillars (Ask · Verify · Trust) MagicCards */}
            <section className="gallery" aria-label="AVT workflow pillars">
              <Link href="/research" className="block h-full">
                <MagicCard className="h-full transition-transform duration-200 hover:-translate-y-0.5">
                  <CardHeader className="p-6 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-mono-num font-semibold text-[var(--accent)]">
                        01 · ASK
                      </span>
                      <ArrowUpRight className="h-4 w-4 text-[var(--muted)]" />
                    </div>
                    <CardTitle>Ask market questions</CardTitle>
                    <CardDescription>
                      Query returns, relative spreads, and statistical volume
                      anomalies in plain English with full source lineage.
                    </CardDescription>
                  </CardHeader>
                </MagicCard>
              </Link>

              <Link href="/compare" className="block h-full">
                <MagicCard className="h-full transition-transform duration-200 hover:-translate-y-0.5">
                  <CardHeader className="p-6 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-mono-num font-semibold text-[var(--accent)]">
                        02 · VERIFY
                      </span>
                      <ArrowUpRight className="h-4 w-4 text-[var(--muted)]" />
                    </div>
                    <CardTitle>Aligned asset spreads</CardTitle>
                    <CardDescription>
                      Compare 2–5 CoinMarketCap IDs over aligned UTC windows
                      with rebased charts, volume z-scores, and gap disclosure.
                    </CardDescription>
                  </CardHeader>
                </MagicCard>
              </Link>

              <Link href="/evidence" className="block h-full">
                <MagicCard className="h-full transition-transform duration-200 hover:-translate-y-0.5">
                  <CardHeader className="p-6 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-mono-num font-semibold text-[var(--accent)]">
                        03 · TRUST
                      </span>
                      <ArrowUpRight className="h-4 w-4 text-[var(--muted)]" />
                    </div>
                    <CardTitle>Audit persisted proof</CardTitle>
                    <CardDescription>
                      Inspect every saved finding alongside its exact endpoint,
                      timestamps, formulas, and raw JSON snapshots.
                    </CardDescription>
                  </CardHeader>
                </MagicCard>
              </Link>
            </section>

            {/* 24h Gainers & Decliners MagicCards */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <MagicCard>
                <CardHeader className="p-6 pb-3 border-b border-[var(--border-soft)]">
                  <div
                    className="flex items-center gap-2 text-[14px] font-semibold"
                    style={{ color: "var(--pos)" }}
                  >
                    <TrendingUp className="h-4 w-4" aria-hidden="true" />
                    Leading 24h gainers
                  </div>
                </CardHeader>
                <CardContent className="p-4">
                  <div className="divide-y divide-[var(--border-soft)]">
                    {overview.topGainers.length === 0 ? (
                      <p className="text-[14px] text-[var(--muted)] py-2 px-2 m-0">
                        No positive 24h movers in the current sample.
                      </p>
                    ) : (
                      overview.topGainers.map((asset) => (
                        <Link
                          key={asset.cmcId}
                          href={`/assets/${asset.cmcId}`}
                          className="flex items-center justify-between py-2.5 px-2.5 hover:bg-[var(--surface-muted)] rounded-[12px] text-[14px] transition-colors"
                        >
                          <span className="font-medium text-[var(--ink)]">
                            {asset.name}{" "}
                            <span className="font-mono-num text-[12px] text-[var(--muted)]">
                              {asset.symbol}
                            </span>
                          </span>
                          <span
                            className="font-mono-num font-medium"
                            style={{ color: "var(--pos)" }}
                          >
                            {formatPct(asset.percentChange24h)}
                          </span>
                        </Link>
                      ))
                    )}
                  </div>
                </CardContent>
              </MagicCard>

              <MagicCard>
                <CardHeader className="p-6 pb-3 border-b border-[var(--border-soft)]">
                  <div
                    className="flex items-center gap-2 text-[14px] font-semibold"
                    style={{ color: "var(--neg)" }}
                  >
                    <TrendingDown className="h-4 w-4" aria-hidden="true" />
                    Steepest 24h decliners
                  </div>
                </CardHeader>
                <CardContent className="p-4">
                  <div className="divide-y divide-[var(--border-soft)]">
                    {overview.topLosers.length === 0 ? (
                      <p className="text-[14px] text-[var(--muted)] py-2 px-2 m-0">
                        No negative 24h movers in the current sample.
                      </p>
                    ) : (
                      overview.topLosers.map((asset) => (
                        <Link
                          key={asset.cmcId}
                          href={`/assets/${asset.cmcId}`}
                          className="flex items-center justify-between py-2.5 px-2.5 hover:bg-[var(--surface-muted)] rounded-[12px] text-[14px] transition-colors"
                        >
                          <span className="font-medium text-[var(--ink)]">
                            {asset.name}{" "}
                            <span className="font-mono-num text-[12px] text-[var(--muted)]">
                              {asset.symbol}
                            </span>
                          </span>
                          <span
                            className="font-mono-num font-medium"
                            style={{ color: "var(--neg)" }}
                          >
                            {formatPct(asset.percentChange24h)}
                          </span>
                        </Link>
                      ))
                    )}
                  </div>
                </CardContent>
              </MagicCard>
            </section>

            {/* Live Market Highlights Table */}
            <MagicCard>
              <div className="px-6 py-4 border-b border-[var(--border-soft)] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[var(--accent)]" />
                  <h2 className="font-display text-[17px] font-semibold text-[var(--ink)] m-0">
                    Live market highlights (USD)
                  </h2>
                </div>
                <span className="font-mono-num text-[12px] text-[var(--muted)]">
                  {overview.meta.listings.endpoint} ·{" "}
                  {formatIsoShort(overview.meta.listings.retrievedAt)}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[14px]">
                  <thead>
                    <tr className="border-b border-[var(--border-soft)] bg-[var(--surface-muted)]/60 text-[12px] text-[var(--muted)] font-medium">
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
                    {overview.highlights.map((a) => (
                      <tr
                        key={a.cmcId}
                        className="hover:bg-[var(--surface-muted)]/50 transition-colors"
                      >
                        <td className="py-3.5 px-6 font-sans">
                          <Link
                            href={`/assets/${a.cmcId}`}
                            className="font-medium text-[var(--ink)] hover:text-[var(--accent)]"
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
                          <Link
                            href={`/research?q=${encodeURIComponent(`Analyze ${a.symbol} over the last 30 days including returns and volume.`)}`}
                            className="text-[13px] font-medium text-[var(--accent)] hover:underline"
                          >
                            Analyze
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </MagicCard>
          </>
        )}
      </div>
    </div>
  );
}
