"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { AlertTriangle, Loader2, Plus, X } from "lucide-react";
import { NormalizedComparisonChart } from "@/components/charts/normalized-comparison-chart";
import { VerityGlyph } from "@/components/layout/app-shell";
import {
  formatIsoShort,
  formatPct,
  formatUsdCompact,
} from "@/components/ui/format";
import { DataModeBadge } from "@/components/ui/status-badges";
import type { AssetSearchResult } from "@/src/modules/assets/resolver";
import type { AssetIdentity, ComparisonReport } from "@/src/shared/types";

const PERIOD_OPTIONS = [7, 30, 90, 180, 365];

const DEFAULT_SELECTED: AssetIdentity[] = [
  { cmcId: 1, name: "Bitcoin", symbol: "BTC", slug: "bitcoin", rank: 1, isActive: true },
  { cmcId: 1027, name: "Ethereum", symbol: "ETH", slug: "ethereum", rank: 2, isActive: true },
  { cmcId: 5426, name: "Solana", symbol: "SOL", slug: "solana", rank: 4, isActive: true },
];

export default function ComparePage() {
  const [selected, setSelected] = useState<AssetIdentity[]>(DEFAULT_SELECTED);
  const [periodDays, setPeriodDays] = useState<number>(30);
  const [searchTerm, setSearchTerm] = useState("");

  const searchQuery = useQuery<{ success: boolean; data: AssetSearchResult }>({
    queryKey: ["compare-asset-search", searchTerm],
    enabled: searchTerm.trim().length > 0,
    queryFn: async () => {
      const res = await fetch(
        `/api/assets/search?q=${encodeURIComponent(searchTerm.trim())}&limit=6`
      );
      return res.json();
    },
  });

  const compareMutation = useMutation({
    mutationFn: async (params: { cmcIds: number[]; periodDays: number }) => {
      const res = await fetch("/api/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message ?? "Comparison failed");
      }
      return json.data as ComparisonReport;
    },
  });

  useEffect(() => {
    if (selected.length >= 2) {
      compareMutation.mutate({
        cmcIds: selected.map((a) => a.cmcId),
        periodDays,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, periodDays]);

  const addAsset = (asset: AssetIdentity) => {
    if (selected.length >= 5) return;
    if (selected.some((a) => a.cmcId === asset.cmcId)) return;
    setSelected((prev) => [...prev, asset]);
    setSearchTerm("");
  };

  const removeAsset = (cmcId: number) => {
    if (selected.length <= 2) return;
    setSelected((prev) => prev.filter((a) => a.cmcId !== cmcId));
  };

  const report = compareMutation.data;

  return (
    <div>
      <header className="hero wrap">
        <div className="flex items-center gap-3.5">
          <div className="avatar">
            <VerityGlyph size={28} />
          </div>
          {report && <DataModeBadge mode={report.dataMode} />}
        </div>
        <h1>Asset comparison</h1>
        <p className="intro">
          Compare two to five CoinMarketCap IDs over aligned UTC daily windows
          with normalized performance charts and reproducible spreads.
        </p>
      </header>

      <div className="wrap space-y-6">
        <section className="card-surface p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {selected.map((asset) => (
                <span
                  key={asset.cmcId}
                  className="inline-flex items-center gap-2 rounded-full border border-[#d8dce1] bg-[#f0f1f3] px-3.5 py-1.5 text-[13px] font-mono-num text-[#06121a]"
                >
                  {asset.symbol} #{asset.cmcId}
                  {selected.length > 2 && (
                    <button
                      type="button"
                      onClick={() => removeAsset(asset.cmcId)}
                      className="text-[#777b7e] hover:text-[#06121a] bg-transparent border-0 p-0 cursor-pointer"
                      aria-label={`Remove ${asset.symbol}`}
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </span>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-[20px] bg-[#f0f1f3]">
              {PERIOD_OPTIONS.map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setPeriodDays(days)}
                  className={`rounded-[16px] px-3.5 py-1.5 text-[13px] font-mono-num font-medium transition-colors cursor-pointer border-0 ${
                    periodDays === days
                      ? "bg-[#02121c] text-white"
                      : "bg-transparent text-[#55545c] hover:text-[#06121a]"
                  }`}
                >
                  {days}d
                </button>
              ))}
            </div>
          </div>

          {selected.length < 5 && (
            <div className="max-w-md space-y-1.5">
              <label
                htmlFor="compare-add-asset"
                className="block text-[13px] font-medium text-[#55545c]"
              >
                Add an asset to compare ({selected.length} of 5 selected)
              </label>
              <input
                id="compare-add-asset"
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="BNB, XRP, ADA, LINK, or SUI"
                className="tpl-input"
              />
              {searchTerm.trim().length > 0 && searchQuery.data?.data && (
                <div className="rounded-[16px] border border-[#eaecef] bg-white p-2.5 space-y-1.5 shadow-md">
                  {searchQuery.data.data.ambiguous && (
                    <p className="text-[12px] text-[#94580a] flex items-center gap-1.5 m-0 px-2 py-1">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      Multiple assets share this ticker — verify the CMC ID.
                    </p>
                  )}
                  {searchQuery.data.data.candidates.map((c) => (
                    <button
                      key={c.cmcId}
                      type="button"
                      onClick={() => addAsset(c)}
                      className="w-full flex items-center justify-between rounded-[12px] px-3 py-2 text-[14px] hover:bg-[#fafafa] text-left bg-transparent border-0 cursor-pointer"
                    >
                      <span className="text-[#06121a]">
                        {c.name}{" "}
                        <span className="font-mono-num text-[12px] text-[#777b7e]">
                          ({c.symbol})
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-num text-[12px] text-[#1475aa]">
                        <Plus className="h-3.5 w-3.5" /> CMC #{c.cmcId}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {compareMutation.isPending && (
          <div className="card-surface p-10 flex items-center justify-center gap-2.5 text-[14px] text-[#777b7e]">
            <Loader2 className="h-4 w-4 animate-spin text-[#1475aa]" />
            Aligning UTC historical series and computing returns…
          </div>
        )}

        {compareMutation.isError && (
          <div
            role="alert"
            className="rounded-[20px] border border-[#f4c6cc] bg-[#fdf1f2] p-4 text-[14px] text-[#a82d3d]"
          >
            {(compareMutation.error as Error).message}
          </div>
        )}

        {report && (
          <>
            <NormalizedComparisonChart report={report} />

            <section className="card-surface overflow-hidden">
              <div className="px-6 py-4 border-b border-[#eaecef] flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[16px] font-medium text-[#06121a] m-0">
                  Reproducible metrics ({report.periodDays}d aligned window)
                </h2>
                <span className="font-mono-num text-[12px] text-[#777b7e]">
                  {formatIsoShort(report.periodStart)} →{" "}
                  {formatIsoShort(report.periodEnd)}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[14px]">
                  <thead>
                    <tr className="border-b border-[#eaecef] bg-[#fafafa] text-[12px] text-[#777b7e] font-medium">
                      <th className="py-3 px-6">Asset</th>
                      <th className="py-3 px-4 text-right">Start price</th>
                      <th className="py-3 px-4 text-right">End price</th>
                      <th className="py-3 px-4 text-right">Return</th>
                      <th className="py-3 px-4 text-right">Market cap Δ</th>
                      <th className="py-3 px-4 text-right">Volume ratio</th>
                      <th className="py-3 px-4 text-right">Volume z-score</th>
                      <th className="py-3 px-6 text-right">Obs / gaps</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0f1f3] font-mono-num">
                    {report.metrics.map((m) => (
                      <tr key={m.cmcId} className="hover:bg-[#fafafa]">
                        <td className="py-3.5 px-6 font-sans">
                          <span className="font-medium text-[#06121a]">
                            {m.name}
                          </span>{" "}
                          <span className="font-mono-num text-[12px] text-[#777b7e]">
                            {m.symbol} #{m.cmcId}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right text-[#62666a]">
                          {formatUsdCompact(m.startPriceUsd)}
                        </td>
                        <td className="py-3.5 px-4 text-right text-[#06121a]">
                          {formatUsdCompact(m.endPriceUsd)}
                        </td>
                        <td
                          className="py-3.5 px-4 text-right font-medium"
                          style={{
                            color:
                              Number(m.returnPct.value ?? 0) >= 0
                                ? "var(--pos)"
                                : "var(--neg)",
                          }}
                        >
                          {formatPct(m.returnPct.value)}
                        </td>
                        <td className="py-3.5 px-4 text-right text-[#62666a]">
                          {formatPct(m.marketCapChangePct.value)}
                        </td>
                        <td className="py-3.5 px-4 text-right text-[#06121a]">
                          {m.volumeRatio.value ? `${m.volumeRatio.value}x` : "—"}
                        </td>
                        <td
                          className="py-3.5 px-4 text-right"
                          style={{
                            color:
                              Math.abs(Number(m.volumeZScore.value ?? 0)) >= 2
                                ? "var(--neg)"
                                : "var(--ink)",
                          }}
                        >
                          {m.volumeZScore.value
                            ? `${m.volumeZScore.value}σ`
                            : "—"}
                        </td>
                        <td className="py-3.5 px-6 text-right text-[#777b7e]">
                          {m.observationCount} / {m.missingCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {report.relativePerformance.length > 0 && (
              <section className="card-surface p-6 space-y-4">
                <h3 className="text-[16px] font-medium text-[#06121a] m-0">
                  Relative performance spreads (Return A − Return B)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {report.relativePerformance.map((rel, idx) => (
                    <div
                      key={idx}
                      className="rounded-[14px] border border-[#eaecef] bg-[#fafafa] px-4 py-3 text-[14px] font-mono-num flex items-center justify-between"
                    >
                      <span className="text-[#06121a]">
                        {rel.assetASymbol} vs {rel.assetBSymbol}
                      </span>
                      <span
                        className="font-medium"
                        style={{
                          color:
                            Number(rel.result.value ?? 0) >= 0
                              ? "var(--pos)"
                              : "var(--neg)",
                        }}
                      >
                        {rel.result.value ?? "N/A"} pp
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {report.limitations.length > 0 && (
              <section className="rounded-[20px] border border-[#f3d9a8] bg-[#fef7ea] p-5 space-y-2">
                <h3 className="text-[15px] font-medium text-[#94580a] m-0">
                  Disclosed data notes and limitations
                </h3>
                <ul className="list-disc pl-5 space-y-1 text-[14px] text-[#06121a] m-0">
                  {report.limitations.map((lim, i) => (
                    <li key={i}>{lim}</li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
