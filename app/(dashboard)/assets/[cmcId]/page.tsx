"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  BookmarkPlus,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Play,
  ShieldCheck,
} from "lucide-react";
import { CoinRiskXrayCard } from "@/components/assets/coin-risk-xray";
import { CoinPracticeRealitySection } from "@/components/assets/practice-reality-section";
import { AssetPriceChart } from "@/components/charts/asset-price-chart";
import {
  CompareButton,
  ResearchButton,
} from "@/components/ui/avt-action-buttons";
import {
  formatIsoShort,
  formatPct,
  formatUsdCompact,
} from "@/components/ui/format";
import { MagicCard } from "@/components/ui/magic-card";
import { DataModeBadge } from "@/components/ui/status-badges";
import { TokenLogo } from "@/components/ui/token-logo";
import type {
  AssetIdentity,
  AssetProfileInfo,
  AssetQuote,
  FearAndGreedSnapshot,
  HistoricalQuotePoint,
} from "@/src/shared/types";

function AssetDetailContent() {
  const params = useParams<{ cmcId: string }>();
  const searchParams = useSearchParams();
  const cmcId = Number(params.cmcId);
  const initialChartMode =
    searchParams.get("mode") === "trader" ? "trader" : "simple";
  const [days, setDays] = useState(30);
  const [addedWatchlist, setAddedWatchlist] = useState(false);
  const [copiedAddr, setCopiedAddr] = useState<string | null>(null);
  const [practiceOpenTick, setPracticeOpenTick] = useState(0);

  const detailQuery = useQuery<{
    success: boolean;
    data: {
      asset: AssetIdentity;
      quote: AssetQuote;
      info?: AssetProfileInfo | null;
      fearAndGreed?: FearAndGreedSnapshot | null;
    };
  }>({
    queryKey: ["asset-detail", cmcId],
    enabled: Number.isInteger(cmcId) && cmcId > 0,
    queryFn: async () => {
      const res = await fetch(`/api/assets/${cmcId}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message ?? "Asset lookup failed");
      }
      return json;
    },
  });

  const historyQuery = useQuery<{
    success: boolean;
    data: { points: HistoricalQuotePoint[] };
  }>({
    queryKey: ["asset-history", cmcId, days],
    enabled: Number.isInteger(cmcId) && cmcId > 0,
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const res = await fetch(`/api/assets/${cmcId}/history?days=${days}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message ?? "History lookup failed");
      }
      return json;
    },
  });

  const history365Query = useQuery<{
    success: boolean;
    data: { points: HistoricalQuotePoint[] };
  }>({
    queryKey: ["asset-history-365", cmcId],
    enabled: Number.isInteger(cmcId) && cmcId > 0,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const res = await fetch(`/api/assets/${cmcId}/history?days=365`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message ?? "1Y history lookup failed");
      }
      return json;
    },
  });

  const watchMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/watchlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cmcId }),
      });
      if (!res.ok) throw new Error("Failed to add to watchlist");
      return res.json();
    },
    onSuccess: () => setAddedWatchlist(true),
  });

  const detail = detailQuery.data?.data;

  return (
    <div>
      <header className="hero wrap">
        <div className="mb-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[14px] text-[var(--muted-dark)] hover:text-[var(--ink)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to overview
          </Link>
        </div>

        {detail ? (
          <>
            <div className="flex items-center gap-3 flex-wrap">
              <div className="h-14 w-14 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] inline-flex items-center justify-center p-2">
                <TokenLogo
                  cmcId={detail.asset.cmcId}
                  symbol={detail.asset.symbol}
                  size={38}
                />
              </div>
              <DataModeBadge mode={detail.quote.dataMode} />
              <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 font-mono-num text-[12px] text-[var(--muted-dark)]">
                CMC ID #{detail.asset.cmcId}
                {detail.asset.rank ? ` · Rank #${detail.asset.rank}` : ""}
              </span>
            </div>

            <h1>
              {detail.asset.name}{" "}
              <span className="font-mono-num text-[var(--muted)] text-[24px]">
                ({detail.asset.symbol})
              </span>
            </h1>
            <p className="intro font-mono-num !text-[13px]">
              Source TS: {formatIsoShort(detail.quote.quoteTimestamp)} ·
              Retrieved: {formatIsoShort(detail.quote.retrievedAt)}
            </p>

            <div className="actions">
              <button
                type="button"
                onClick={() => {
                  setPracticeOpenTick((n) => n + 1);
                  document
                    .getElementById("practice-simulator")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                className="btn-3d-primary px-5 py-2.5 text-[13.5px]"
              >
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                Practice with $100 first
              </button>
              <ResearchButton
                href={`/research?q=${encodeURIComponent(`Analyze ${detail.asset.name} (${detail.asset.symbol}) over the last 30 days including returns and volume.`)}`}
                size="md"
              >
                Analyze with AVT
              </ResearchButton>
              <CompareButton href="/compare" size="md">
                Compare Coins
              </CompareButton>
              <button
                type="button"
                onClick={() => watchMutation.mutate()}
                disabled={watchMutation.isPending || addedWatchlist}
                className="button"
              >
                {addedWatchlist ? (
                  <>
                    <Check
                      className="h-4 w-4"
                      style={{ color: "var(--pos)" }}
                    />
                    Saved in watchlist
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="h-4 w-4" />
                    Watch asset
                  </>
                )}
              </button>
            </div>
          </>
        ) : detailQuery.isLoading ? (
          <div className="card-surface h-44 animate-pulse" />
        ) : null}
      </header>

      <div className="wrap space-y-6">
        {detailQuery.isError && (
          <div
            role="alert"
            className="rounded-[20px] border border-rose-500/30 bg-rose-500/10 p-5 text-[14px] text-rose-700 dark:text-rose-300"
          >
            {(detailQuery.error as Error).message}
          </div>
        )}

        {detail && (
          <>
            <section className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              <MagicCard>
                <div className="p-5 space-y-1">
                  <p className="text-[12px] text-[var(--muted)] m-0">
                    Price (USD)
                  </p>
                  <p className="font-mono-num text-[21px] font-semibold text-[var(--ink)] m-0">
                    {formatUsdCompact(detail.quote.priceUsd)}
                  </p>
                </div>
              </MagicCard>
              <MagicCard>
                <div className="p-5 space-y-1">
                  <p className="text-[12px] text-[var(--muted)] m-0">
                    Market cap (USD)
                  </p>
                  <p className="font-mono-num text-[19px] font-semibold text-[var(--ink)] m-0">
                    {formatUsdCompact(detail.quote.marketCapUsd)}
                  </p>
                </div>
              </MagicCard>
              <MagicCard>
                <div className="p-5 space-y-1">
                  <p className="text-[12px] text-[var(--muted)] m-0">
                    24h volume (USD)
                  </p>
                  <p className="font-mono-num text-[19px] font-semibold text-[var(--ink)] m-0">
                    {formatUsdCompact(detail.quote.volume24hUsd)}
                  </p>
                </div>
              </MagicCard>
              <MagicCard>
                <div className="p-5 space-y-1">
                  <p className="text-[12px] text-[var(--muted)] m-0">
                    24h change
                  </p>
                  <p
                    className="font-mono-num text-[19px] font-semibold m-0"
                    style={{
                      color:
                        (detail.quote.percentChange24h ?? 0) >= 0
                          ? "var(--pos)"
                          : "var(--neg)",
                    }}
                  >
                    {formatPct(detail.quote.percentChange24h)}
                  </p>
                </div>
              </MagicCard>
              <MagicCard>
                <div className="p-5 space-y-1">
                  <p className="text-[12px] text-[var(--muted)] m-0">
                    7d change
                  </p>
                  <p
                    className="font-mono-num text-[19px] font-semibold m-0"
                    style={{
                      color:
                        (detail.quote.percentChange7d ?? 0) >= 0
                          ? "var(--pos)"
                          : "var(--neg)",
                    }}
                  >
                    {formatPct(detail.quote.percentChange7d)}
                  </p>
                </div>
              </MagicCard>
            </section>

            {historyQuery.data?.data?.points && (
              <AssetPriceChart
                symbol={detail.asset.symbol}
                name={detail.asset.name}
                cmcId={detail.asset.cmcId}
                points={historyQuery.data.data.points}
                days={days}
                initialMode={initialChartMode}
                onDaysChange={setDays}
                onRefresh={async () => {
                  await Promise.all([
                    detailQuery.refetch(),
                    historyQuery.refetch(),
                  ]);
                }}
                dataMode={detail.quote.dataMode}
              />
            )}

            {/* Plain-English Risk-in-Dollars Brief + Interactive "$100 Practice First" Simulator */}
            <CoinPracticeRealitySection
              asset={detail.asset}
              quote={detail.quote}
              historyPoints={
                history365Query.data?.data?.points ??
                historyQuery.data?.data?.points ??
                []
              }
              fearAndGreed={detail.fearAndGreed}
              openTrigger={practiceOpenTick}
            />

            {/* 5-Check Beginner Coin Safety & Risk X-Ray */}
            <CoinRiskXrayCard
              quote={detail.quote}
              info={detail.info}
              points={historyQuery.data?.data?.points}
            />

            {/* Official Coin Profile, Safety Links & Contract Checker (/v2/cryptocurrency/info) */}
            {detail.info && (
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2">
                <MagicCard className="lg:col-span-7">
                  <div className="p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-display text-[18px] font-semibold text-[var(--ink)] m-0">
                        What is {detail.asset.name}?
                      </h2>
                      {detail.info.dateLaunched && (
                        <span className="font-mono-num text-[11.5px] rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-0.5 text-[var(--muted)]">
                          Launched {detail.info.dateLaunched.slice(0, 10)}
                        </span>
                      )}
                    </div>

                    {detail.info.notice && (
                      <div className="rounded-[14px] border border-amber-500/35 bg-amber-500/10 p-3.5 text-[13px] text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{detail.info.notice}</span>
                      </div>
                    )}

                    <p className="text-[14.5px] leading-[1.68] text-[var(--muted-dark)] m-0">
                      {detail.info.description ||
                        `${detail.asset.name} (${detail.asset.symbol}) is tracked live on CoinMarketCap.`}
                    </p>

                    {detail.info.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {detail.info.tags.slice(0, 8).map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full border border-[var(--border-soft)] bg-[var(--surface-elevated)] px-2.5 py-0.5 text-[11.5px] text-[var(--muted-dark)]"
                          >
                            {tag.replaceAll("-", " ")}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </MagicCard>

                <MagicCard className="lg:col-span-5">
                  <div className="p-6 space-y-4">
                    <div className="flex items-center gap-2">
                      <ShieldCheck
                        className="h-4 w-4 text-emerald-500 shrink-0"
                        aria-hidden="true"
                      />
                      <h2 className="font-display text-[17px] font-semibold text-[var(--ink)] m-0">
                        Official Links &amp; Contracts
                      </h2>
                    </div>

                    <p className="text-[12.5px] text-[var(--muted)] m-0">
                      Verified directly from CoinMarketCap so you can avoid fake websites and clone tokens.
                    </p>

                    {/* Official Links */}
                    <div className="flex flex-wrap gap-2">
                      {detail.info.urls.website[0] && (
                        <a
                          href={detail.info.urls.website[0]}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--ink)] hover:border-[var(--muted)]"
                        >
                          <Globe className="h-3.5 w-3.5" />
                          Website
                          <ExternalLink className="h-3 w-3 opacity-60" />
                        </a>
                      )}
                      {detail.info.urls.technicalDoc[0] && (
                        <a
                          href={detail.info.urls.technicalDoc[0]}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--ink)] hover:border-[var(--muted)]"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Whitepaper
                          <ExternalLink className="h-3 w-3 opacity-60" />
                        </a>
                      )}
                      {detail.info.urls.twitter[0] && (
                        <a
                          href={detail.info.urls.twitter[0]}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--ink)] hover:border-[var(--muted)]"
                        >
                          X / Twitter
                          <ExternalLink className="h-3 w-3 opacity-60" />
                        </a>
                      )}
                      {detail.info.urls.explorer[0] && (
                        <a
                          href={detail.info.urls.explorer[0]}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--ink)] hover:border-[var(--muted)]"
                        >
                          Explorer
                          <ExternalLink className="h-3 w-3 opacity-60" />
                        </a>
                      )}
                      {detail.info.urls.sourceCode[0] && (
                        <a
                          href={detail.info.urls.sourceCode[0]}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--ink)] hover:border-[var(--muted)]"
                        >
                          Source Code
                          <ExternalLink className="h-3 w-3 opacity-60" />
                        </a>
                      )}
                    </div>

                    {/* Official Smart Contracts */}
                    {detail.info.contracts.length > 0 ? (
                      <div className="space-y-2 pt-2 border-t border-[var(--border-soft)]">
                        <p className="text-[12px] font-semibold text-[var(--muted-dark)] m-0">
                          Verified Contract Addresses
                        </p>
                        <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                          {detail.info.contracts.slice(0, 4).map((c) => {
                            const short =
                              c.address.length > 18
                                ? `${c.address.slice(0, 8)}...${c.address.slice(-6)}`
                                : c.address;
                            const isCopied = copiedAddr === c.address;
                            return (
                              <div
                                key={`${c.platform}-${c.address}`}
                                className="flex items-center justify-between gap-2 rounded-[12px] border border-[var(--border-soft)] bg-[var(--surface-elevated)]/70 px-3 py-2 text-[12px]"
                              >
                                <div className="min-w-0">
                                  <span className="block text-[11px] text-[var(--muted)] truncate">
                                    {c.platform}
                                  </span>
                                  <span className="font-mono-num text-[var(--ink)]">
                                    {short}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    void navigator.clipboard?.writeText(c.address);
                                    setCopiedAddr(c.address);
                                    setTimeout(() => setCopiedAddr(null), 1600);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer shrink-0"
                                >
                                  {isCopied ? (
                                    <>
                                      <Check className="h-3 w-3 text-emerald-500" />
                                      Copied
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="h-3 w-3" />
                                      Copy
                                    </>
                                  )}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <p className="text-[12px] text-[var(--muted)] pt-2 border-t border-[var(--border-soft)] m-0">
                        {detail.asset.name} runs on its own native blockchain rather than a smart contract token.
                      </p>
                    )}
                  </div>
                </MagicCard>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function AssetDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="wrap hero text-[15px] text-[var(--muted)]">
          Loading live coin data...
        </div>
      }
    >
      <AssetDetailContent />
    </Suspense>
  );
}
