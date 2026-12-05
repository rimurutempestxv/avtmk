"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ArrowRight, BookmarkPlus, Check } from "lucide-react";
import { AssetPriceChart } from "@/components/charts/asset-price-chart";
import {
  formatIsoShort,
  formatPct,
  formatUsdCompact,
} from "@/components/ui/format";
import { DataModeBadge } from "@/components/ui/status-badges";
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
    <div className="vm-wrap py-12 lg:py-16 space-y-8">
      <div>
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-[14px] font-medium text-[var(--p-muted)] hover:text-[var(--p-ink)] no-underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to overview
        </Link>
      </div>

      {detailQuery.isLoading && (
        <div className="h-48 vm-panel animate-pulse" />
      )}

      {detailQuery.isError && (
        <div
          role="alert"
          className="rounded-[6px] border border-[#d47a72]/50 bg-[#d47a72]/12 p-4 text-[14px] text-[#e5a29c]"
        >
          {(detailQuery.error as Error).message}
        </div>
      )}

      {detail && (
        <>
          <section className="vm-panel p-6 sm:p-8 space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="font-mono-num text-[13px] text-[var(--p-accent)]">
                    CMC ID #{detail.asset.cmcId}
                  </span>
                  <DataModeBadge mode={detail.quote.dataMode} />
                  {detail.asset.rank && (
                    <span className="rounded-[4px] border border-[var(--p-line)] bg-[var(--p-bg)] px-2.5 py-0.5 font-mono-num text-[13px] text-[var(--p-muted)]">
                      Rank #{detail.asset.rank}
                    </span>
                  )}
                </div>
                <h1 className="font-display text-[36px] sm:text-[46px] leading-[1.06] tracking-[-0.035em] text-[var(--p-ink)] m-0">
                  {detail.asset.name}{" "}
                  <span className="font-mono-num text-[var(--p-muted)] text-[26px]">
                    ({detail.asset.symbol})
                  </span>
                </h1>
                <p className="font-mono-num text-[13px] text-[var(--p-muted)] m-0">
                  Source timestamp: {formatIsoShort(detail.quote.quoteTimestamp)}{" "}
                  · Retrieved: {formatIsoShort(detail.quote.retrievedAt)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => watchMutation.mutate()}
                  disabled={watchMutation.isPending || addedWatchlist}
                  className="vm-btn vm-btn-secondary"
                >
                  {addedWatchlist ? (
                    <>
                      <Check
                        className="h-4 w-4 text-[var(--p-accent)]"
                        aria-hidden="true"
                      />
                      Saved in watchlist
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
                      Watch asset
                    </>
                  )}
                </button>
                <Link
                  href={`/research?q=${encodeURIComponent(`Analyze ${detail.asset.name} (${detail.asset.symbol}) over the last 30 days including returns and volume.`)}`}
                  className="vm-btn vm-btn-primary"
                >
                  Run research
                  <ArrowRight className="h-4 w-4 m-arrow" aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-5 gap-6 pt-6 border-t border-[var(--p-line)]">
              <div>
                <p className="text-[13px] font-medium text-[var(--p-muted)] m-0">
                  Price (USD)
                </p>
                <p className="font-mono-num text-[24px] text-[var(--p-ink)] mt-1 m-0">
                  {formatUsdCompact(detail.quote.priceUsd)}
                </p>
              </div>
              <div>
                <p className="text-[13px] font-medium text-[var(--p-muted)] m-0">
                  Market cap (USD)
                </p>
                <p className="font-mono-num text-[20px] text-[var(--p-ink)] mt-1 m-0">
                  {formatUsdCompact(detail.quote.marketCapUsd)}
                </p>
              </div>
              <div>
                <p className="text-[13px] font-medium text-[var(--p-muted)] m-0">
                  24h volume (USD)
                </p>
                <p className="font-mono-num text-[20px] text-[var(--p-ink)] mt-1 m-0">
                  {formatUsdCompact(detail.quote.volume24hUsd)}
                </p>
              </div>
              <div>
                <p className="text-[13px] font-medium text-[var(--p-muted)] m-0">
                  24h change
                </p>
                <p
                  className="font-mono-num text-[20px] mt-1 m-0"
                  style={{
                    color:
                      (detail.quote.percentChange24h ?? 0) >= 0
                        ? "var(--p-pos)"
                        : "var(--p-neg)",
                  }}
                >
                  {formatPct(detail.quote.percentChange24h)}
                </p>
              </div>
              <div>
                <p className="text-[13px] font-medium text-[var(--p-muted)] m-0">
                  7d change
                </p>
                <p
                  className="font-mono-num text-[20px] mt-1 m-0"
                  style={{
                    color:
                      (detail.quote.percentChange7d ?? 0) >= 0
                        ? "var(--p-pos)"
                        : "var(--p-neg)",
                  }}
                >
                  {formatPct(detail.quote.percentChange7d)}
                </p>
              </div>
            </div>
          </section>

          <div className="flex items-center justify-end gap-2">
            {PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setDays(p)}
                className={`rounded-[4px] min-h-[38px] px-3.5 text-[14px] font-mono-num font-medium transition-colors cursor-pointer ${
                  days === p
                    ? "bg-[var(--p-accent)] text-[var(--p-accent-ink)] border border-[var(--p-accent)]"
                    : "border border-[var(--p-line)] bg-[var(--p-surface)] text-[var(--p-muted)] hover:text-[var(--p-ink)]"
                }`}
              >
                {p}d
              </button>
            ))}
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
  );
}
