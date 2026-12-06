"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  Play,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import SplitText from "@/components/SplitText";
import {
  formatIsoShort,
  formatPct,
  formatUsdCompact,
} from "@/components/ui/format";
import { MagicCard } from "@/components/ui/magic-card";
import { ThinkingLoader } from "@/components/ui/thinking-loader";
import { Link000, Link002 } from "@/src/components/ui/skiper-ui/skiper40";
import type { MarketOverviewPayload } from "@/src/modules/market/service";

type FilterKind = "all" | "gainers" | "decliners";

export default function OverviewPage() {
  const [filter, setFilter] = useState<FilterKind>("all");
  const [moverMode, setMoverMode] = useState<"gainers" | "decliners">("gainers");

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
      {/* Centered Editorial Hero matching Bencho reference */}
      <section className="wrap relative pt-16 sm:pt-20 pb-14 text-center">
        <div className="mx-auto max-w-2xl space-y-5">
          <div className="flex justify-center">
            <SplitText
              text="AVT — Ask · Verify · Trust"
              tag="h1"
              trigger="load"
              effect="rise"
              delay={22}
              duration={0.8}
              textAlign="center"
              className="font-display text-[38px] sm:text-[52px] font-semibold tracking-[-0.035em] leading-[1.08] text-[var(--ink)] m-0"
            />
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
          <div className="relative pt-6 pb-8 flex items-center justify-center">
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
          </div>
        </div>
      </section>

      {/* Filter Pill Bar matching "All ▾   Newest ▾" */}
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
              <div
                key={n}
                className="showcase-stage animate-pulse"
              />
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
            {/* 2-Column Matte Showcase Bento Grid mirroring the Bencho screenshot */}
            <section
              className="grid grid-cols-1 md:grid-cols-2 gap-5"
              aria-label="AVT live intelligence showcase"
            >
              {/* Block 1 (Top-Left): Nested centered Market Pulse widget mirroring "Huddle" */}
              <MagicCard className="rounded-[26px]">
                <div className="showcase-stage border-0 bg-transparent">
                  <div className="showcase-inner w-full max-w-[330px] mx-auto space-y-5">
                    <div className="flex items-center justify-between">
                      <span className="text-[14px] font-medium text-[var(--ink)]">
                        Global Market
                      </span>
                      <span
                        className="font-mono-num text-[12px] font-medium"
                        style={{
                          color:
                            (overview.global.totalMarketCapChange24h ?? 0) >= 0
                              ? "var(--pos)"
                              : "var(--neg)",
                        }}
                      >
                        {formatPct(overview.global.totalMarketCapChange24h)}
                      </span>
                    </div>

                    {/* Twin circular dominance badges mirroring the two avatars in Huddle */}
                    <div className="flex items-center justify-center gap-7 py-1">
                      <Link
                        href="/assets/1"
                        className="flex flex-col items-center gap-1.5 group"
                      >
                        <span className="h-14 w-14 rounded-full border border-[var(--border)] bg-[var(--surface)] inline-flex items-center justify-center font-mono-num text-[14px] font-semibold text-[var(--ink)] group-hover:border-[var(--muted)] transition-colors">
                          BTC
                        </span>
                        <span className="font-mono-num text-[12px] text-[var(--muted)]">
                          {overview.global.btcDominance !== null
                            ? `${overview.global.btcDominance.toFixed(1)}%`
                            : "—"}
                        </span>
                      </Link>

                      <Link
                        href="/assets/1027"
                        className="flex flex-col items-center gap-1.5 group"
                      >
                        <span className="h-14 w-14 rounded-full border border-[var(--border)] bg-[var(--surface)] inline-flex items-center justify-center font-mono-num text-[14px] font-semibold text-[var(--ink)] group-hover:border-[var(--muted)] transition-colors">
                          ETH
                        </span>
                        <span className="font-mono-num text-[12px] text-[var(--muted)]">
                          {overview.global.ethDominance !== null
                            ? `${overview.global.ethDominance.toFixed(1)}%`
                            : "—"}
                        </span>
                      </Link>
                    </div>

                    <div className="flex items-center justify-between text-[12px] font-mono-num text-[var(--muted)] px-1">
                      <span>
                        Cap{" "}
                        <strong className="text-[var(--ink)] font-medium">
                          {formatUsdCompact(overview.global.totalMarketCapUsd)}
                        </strong>
                      </span>
                      <span>
                        Vol{" "}
                        <strong className="text-[var(--ink)] font-medium">
                          {formatUsdCompact(overview.global.totalVolume24hUsd)}
                        </strong>
                      </span>
                    </div>

                    <Link
                      href={`/research?q=${encodeURIComponent("What is the current global crypto market cap, 24h volume, and BTC dominance?")}`}
                      className="inline-flex items-center justify-center w-full h-11 rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] text-[13.5px] font-semibold hover:opacity-90 active:scale-[0.99] transition-all"
                    >
                      Verify market brief
                    </Link>
                  </div>

                  {/* Bottom-right circular stage utility buttons */}
                  <div className="absolute bottom-4 right-4 flex items-center gap-2">
                    <Link
                      href="/research"
                      aria-label="Run AI market brief"
                      className="h-9 w-9 rounded-full bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--ink)] inline-flex items-center justify-center hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                    </Link>
                    <Link
                      href="/compare"
                      aria-label="Tune asset comparison"
                      className="h-9 w-9 rounded-full bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--muted-dark)] hover:text-[var(--ink)] inline-flex items-center justify-center hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </MagicCard>

              {/* Block 2 (Top-Right): Centered circular white arrow button stage mirroring screenshot */}
              <MagicCard className="rounded-[26px]">
                <div className="showcase-stage border-0 bg-transparent items-center justify-center text-center">
                  <div className="absolute top-5 left-5">
                    <ThinkingLoader
                      done
                      doneLabel={
                        overview.dataMode === "LIVE"
                          ? "Live CMC verified"
                          : "Demo fixture active"
                      }
                      size="sm"
                    />
                  </div>

                  <Link
                    href="/research"
                    aria-label="Launch AVT AI Research"
                    className="group/orb inline-flex flex-col items-center gap-4"
                  >
                    <span className="h-16 w-16 rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] ring-[10px] ring-[var(--surface-elevated)] inline-flex items-center justify-center transition-transform duration-200 group-hover/orb:scale-105">
                      <ArrowUpRight className="h-6 w-6 transition-transform duration-200 group-hover/orb:translate-x-0.5 group-hover/orb:-translate-y-0.5" />
                    </span>
                    <span className="text-[13px] font-medium text-[var(--muted)] group-hover/orb:text-[var(--ink)] transition-colors">
                      Launch AI Research Workbench
                    </span>
                  </Link>

                  <div className="absolute bottom-4 right-4 flex items-center gap-2">
                    <Link
                      href="/research"
                      aria-label="Open research"
                      className="h-9 w-9 rounded-full bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--ink)] inline-flex items-center justify-center hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                    </Link>
                    <Link
                      href="/evidence"
                      aria-label="Inspect evidence ledger"
                      className="h-9 w-9 rounded-full bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--muted-dark)] hover:text-[var(--ink)] inline-flex items-center justify-center hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </MagicCard>

              {/* Block 3 (Bottom-Left): Nested card mirroring "Context | Compact" */}
              <MagicCard className="rounded-[26px]">
                <div className="showcase-stage border-0 bg-transparent">
                  <div className="showcase-inner w-full max-w-[360px] mx-auto space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-medium text-[var(--ink)]">
                        Top Movers
                      </span>
                      <div className="inline-flex items-center gap-1 rounded-full bg-[var(--surface)] border border-[var(--border)] p-0.5">
                        <button
                          type="button"
                          onClick={() => setMoverMode("gainers")}
                          className={`rounded-full px-3 py-1 text-[12px] font-medium border-0 cursor-pointer transition-colors ${
                            moverMode === "gainers"
                              ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)]"
                              : "bg-transparent text-[var(--muted)] hover:text-[var(--ink)]"
                          }`}
                        >
                          Gainers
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
                          Decliners
                        </button>
                      </div>
                    </div>

                    <div className="divide-y divide-[var(--border)]">
                      {activeMovers.length === 0 ? (
                        <p className="text-[13px] text-[var(--muted)] py-3 m-0">
                          No matching 24h movers in current sample.
                        </p>
                      ) : (
                        activeMovers.slice(0, 4).map((asset) => (
                          <Link
                            key={asset.cmcId}
                            href={`/assets/${asset.cmcId}`}
                            className="flex items-center justify-between py-2.5 px-1.5 hover:bg-[var(--surface)] rounded-[10px] text-[13.5px] transition-colors"
                          >
                            <span className="font-medium text-[var(--ink)] truncate">
                              {asset.name}{" "}
                              <span className="font-mono-num text-[11.5px] text-[var(--muted)]">
                                {asset.symbol}
                              </span>
                            </span>
                            <span
                              className="font-mono-num text-[13px] font-medium shrink-0"
                              style={{
                                color:
                                  (asset.percentChange24h ?? 0) >= 0
                                    ? "var(--pos)"
                                    : "var(--neg)",
                              }}
                            >
                              {formatPct(asset.percentChange24h)}
                            </span>
                          </Link>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="absolute bottom-4 right-4 flex items-center gap-2">
                    <Link
                      href="/compare"
                      aria-label="Compare top movers"
                      className="h-9 w-9 rounded-full bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--ink)] inline-flex items-center justify-center hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                    </Link>
                  </div>
                </div>
              </MagicCard>

              {/* Block 4 (Bottom-Right): Verification & Evidence Ledger card with Skiper40 Links */}
              <MagicCard className="rounded-[26px]">
                <div className="showcase-stage border-0 bg-transparent">
                  <div className="showcase-inner w-full max-w-[360px] mx-auto space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-medium text-[var(--ink)]">
                        Evidence Ledger
                      </span>
                      <span className="rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] px-3 py-1 text-[11.5px] font-semibold">
                        Verified
                      </span>
                    </div>

                    <p className="text-[13px] leading-relaxed text-[var(--muted)] m-0">
                      Every finding is backed by canonical CoinMarketCap IDs,
                      exact UTC timestamps, and reproducible backend arithmetic.
                    </p>

                    <div className="space-y-2.5 pt-1 text-[13.5px] font-medium text-[var(--ink)]">
                      <Link002 href="/evidence" className="w-fit">
                        Inspect persisted evidence ledger
                      </Link002>
                      <Link002 href="/compare" className="w-fit">
                        Compare aligned 2–5 asset spreads
                      </Link002>
                      <Link000 href="/watchlist" className="w-fit text-[var(--muted-dark)] hover:text-[var(--ink)]">
                        Manage watchlist &amp; USD alerts
                      </Link000>
                    </div>
                  </div>

                  <div className="absolute bottom-4 right-4 flex items-center gap-2">
                    <Link
                      href="/evidence"
                      aria-label="Open evidence ledger"
                      className="h-9 w-9 rounded-full bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--ink)] inline-flex items-center justify-center hover:bg-[var(--surface-hover)] transition-colors"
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
