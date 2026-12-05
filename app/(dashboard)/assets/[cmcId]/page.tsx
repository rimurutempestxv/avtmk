"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, BookmarkPlus, Check, FileSearch } from "lucide-react";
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
    <div className="space-y-6">
      <div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-sky-300"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Market Overview
        </Link>
      </div>

      {detailQuery.isLoading && (
        <div className="h-36 rounded-lg border border-slate-800 bg-[#111827] animate-pulse" />
      )}

      {detailQuery.isError && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {(detailQuery.error as Error).message}
        </div>
      )}

      {detail && (
        <>
          <section className="rounded-lg border border-slate-800 bg-[#111827] p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs text-sky-400">
                    CMC ID #{detail.asset.cmcId}
                  </span>
                  <DataModeBadge mode={detail.quote.dataMode} />
                  {detail.asset.rank && (
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                      Rank #{detail.asset.rank}
                    </span>
                  )}
                </div>
                <h1 className="text-2xl font-semibold text-slate-100">
                  {detail.asset.name}{" "}
                  <span className="font-mono text-slate-400 text-lg">
                    ({detail.asset.symbol})
                  </span>
                </h1>
                <p className="font-mono text-[11px] text-slate-400">
                  Source TS: {formatIsoShort(detail.quote.quoteTimestamp)} ·
                  Retrieved: {formatIsoShort(detail.quote.retrievedAt)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => watchMutation.mutate()}
                  disabled={watchMutation.isPending || addedWatchlist}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  {addedWatchlist ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      In Watchlist
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="h-3.5 w-3.5" />
                      Watch Asset
                    </>
                  )}
                </button>
                <Link
                  href={`/research?q=${encodeURIComponent(`Analyze ${detail.asset.name} (${detail.asset.symbol}) over the last 30 days including returns and volume.`)}`}
                  className="inline-flex items-center gap-1.5 rounded-md bg-sky-500 px-3.5 py-2 text-xs font-medium text-slate-950 hover:bg-sky-400"
                >
                  <FileSearch className="h-3.5 w-3.5" />
                  Analyze with AI
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 pt-2 border-t border-slate-800">
              <div>
                <p className="text-xs text-slate-400">Price (USD)</p>
                <p className="text-xl font-mono font-semibold text-slate-100 mt-0.5">
                  {formatUsdCompact(detail.quote.priceUsd)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Market Cap (USD)</p>
                <p className="text-lg font-mono text-slate-200 mt-0.5">
                  {formatUsdCompact(detail.quote.marketCapUsd)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">24h Volume (USD)</p>
                <p className="text-lg font-mono text-slate-200 mt-0.5">
                  {formatUsdCompact(detail.quote.volume24hUsd)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">24h Change</p>
                <p
                  className={`text-lg font-mono mt-0.5 ${
                    (detail.quote.percentChange24h ?? 0) >= 0
                      ? "text-emerald-400"
                      : "text-rose-400"
                  }`}
                >
                  {formatPct(detail.quote.percentChange24h)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">7d Change</p>
                <p
                  className={`text-lg font-mono mt-0.5 ${
                    (detail.quote.percentChange7d ?? 0) >= 0
                      ? "text-emerald-400"
                      : "text-rose-400"
                  }`}
                >
                  {formatPct(detail.quote.percentChange7d)}
                </p>
              </div>
            </div>
          </section>

          <div className="flex items-center justify-end gap-1.5">
            {PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setDays(p)}
                className={`rounded px-2.5 py-1 text-xs font-mono ${
                  days === p
                    ? "bg-sky-500 text-slate-950 font-semibold"
                    : "border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
                }`}
              >
                {p}D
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
