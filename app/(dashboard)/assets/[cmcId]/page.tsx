"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, BookmarkPlus, Check } from "lucide-react";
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
  AssetQuote,
  HistoricalQuotePoint,
} from "@/src/shared/types";

const PERIODS = [7, 30, 90, 365];

export default function AssetDetailPage() {
  const params = useParams<{ cmcId: string }>();
  const cmcId = Number(params.cmcId);
  const [days, setDays] = useState(30);
  const [addedWatchlist, setAddedWatchlist] = useState(false);

  const detailQuery = useQuery<{
    success: boolean;
    data: { asset: AssetIdentity; quote: AssetQuote };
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
    queryFn: async () => {
      const res = await fetch(`/api/assets/${cmcId}/history?days=${days}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message ?? "History lookup failed");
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

            <div className="flex justify-end">
              <div className="inline-flex items-center gap-1 p-1 rounded-[18px] bg-[var(--surface-muted)]">
                {PERIODS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setDays(p)}
                    className={`rounded-[14px] px-3.5 py-1.5 text-[13px] font-mono-num font-medium transition-colors cursor-pointer border-0 ${
                      days === p
                        ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)]"
                        : "bg-transparent text-[var(--muted-dark)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {p}d
                  </button>
                ))}
              </div>
            </div>

            {historyQuery.data?.data?.points && (
              <AssetPriceChart
                symbol={detail.asset.symbol}
                points={historyQuery.data.data.points}
                days={days}
                dataMode={detail.quote.dataMode}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
