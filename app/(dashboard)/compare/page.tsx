"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { AlertTriangle, Loader2, Plus, X } from "lucide-react";
import { NormalizedComparisonChart } from "@/components/charts/normalized-comparison-chart";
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
    <div className="vm-wrap py-12 lg:py-16 space-y-8">
      <div className="vm-enter-1 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-[62ch] space-y-2">
          <h1 className="font-display text-[36px] sm:text-[48px] leading-[1.06] tracking-[-0.035em] text-[var(--p-ink)] m-0">
            Compare crypto assets over aligned windows
          </h1>
          <p className="text-[16px] text-[var(--p-muted)] m-0">
            Select two to five CoinMarketCap IDs. Daily observations are aligned
            by UTC date so mismatched windows are never silently compared.
          </p>
        </div>
        {report && <DataModeBadge mode={report.dataMode} />}
      </div>

      <section className="vm-panel p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {selected.map((asset) => (
              <span
                key={asset.cmcId}
                className="inline-flex items-center gap-2 rounded-[4px] border border-[#8fa68e]/50 bg-[#8fa68e]/12 px-3 min-h-[38px] text-[14px] font-mono-num text-[var(--p-ink)]"
              >
                {asset.symbol} #{asset.cmcId}
                {selected.length > 2 && (
                  <button
                    type="button"
                    onClick={() => removeAsset(asset.cmcId)}
                    className="text-[var(--p-muted)] hover:text-[var(--p-ink)] bg-transparent border-0 p-0 cursor-pointer"
                    aria-label={`Remove ${asset.symbol}`}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {PERIOD_OPTIONS.map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setPeriodDays(days)}
                className={`rounded-[4px] min-h-[38px] px-3.5 text-[14px] font-mono-num font-medium transition-colors cursor-pointer ${
                  periodDays === days
                    ? "bg-[var(--p-accent)] text-[var(--p-accent-ink)] border border-[var(--p-accent)]"
                    : "border border-[var(--p-line)] bg-[var(--p-bg)] text-[var(--p-muted)] hover:text-[var(--p-ink)]"
                }`}
              >
                {days}d
              </button>
            ))}
          </div>
        </div>

        {selected.length < 5 && (
          <div className="max-w-md space-y-2">
            <label
              htmlFor="compare-add-asset"
              className="block text-[14px] font-medium text-[var(--p-ink)]"
            >
              Add an asset to compare ({selected.length} of 5 selected)
            </label>
            <input
              id="compare-add-asset"
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="BNB, XRP, ADA, LINK, or SUI"
              className="vm-input"
            />
            {searchTerm.trim().length > 0 && searchQuery.data?.data && (
              <div className="rounded-[6px] border border-[var(--p-line-strong)] bg-[var(--p-bg)] p-2.5 space-y-1.5">
                {searchQuery.data.data.ambiguous && (
                  <p className="text-[13px] text-[#e3c98a] flex items-center gap-1.5 m-0 px-2 py-1">
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Multiple assets share this symbol — check the CMC ID before
                    adding.
                  </p>
                )}
                {searchQuery.data.data.candidates.map((c) => (
                  <button
                    key={c.cmcId}
                    type="button"
                    onClick={() => addAsset(c)}
                    className="w-full flex items-center justify-between rounded-[4px] px-3 min-h-[44px] text-[14px] hover:bg-[var(--p-surface)] text-left bg-transparent border-0 cursor-pointer"
                  >
                    <span className="text-[var(--p-ink)]">
                      {c.name}{" "}
                      <span className="font-mono-num text-[var(--p-muted)]">
                        ({c.symbol})
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono-num text-[13px] text-[var(--p-accent)]">
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" /> CMC #
                      {c.cmcId}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {compareMutation.isPending && (
        <div className="vm-panel p-10 flex items-center justify-center gap-2.5 text-[15px] text-[var(--p-muted)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--p-accent)]" aria-hidden="true" />
          Aligning UTC historical series and computing returns…
        </div>
      )}

      {compareMutation.isError && (
        <div
          role="alert"
          className="rounded-[6px] border border-[#d47a72]/50 bg-[#d47a72]/12 p-4 text-[14px] text-[#e5a29c]"
        >
          {(compareMutation.error as Error).message}
        </div>
      )}

      {report && (
        <>
          <NormalizedComparisonChart report={report} />

          <section className="vm-panel overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--p-line)] flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-[20px] text-[var(--p-ink)] m-0">
                Reproducible metrics ({report.periodDays}d aligned window)
              </h2>
              <span className="font-mono-num text-[13px] text-[var(--p-muted)]">
                {formatIsoShort(report.periodStart)} →{" "}
                {formatIsoShort(report.periodEnd)}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[14px]">
                <thead>
                  <tr className="border-b border-[var(--p-line)] bg-[var(--p-bg)] text-[13px] text-[var(--p-muted)] font-medium">
                    <th className="py-3 px-5">Asset</th>
                    <th className="py-3 px-5 text-right">Start price</th>
                    <th className="py-3 px-5 text-right">End price</th>
                    <th className="py-3 px-5 text-right">Return</th>
                    <th className="py-3 px-5 text-right">Market cap Δ</th>
                    <th className="py-3 px-5 text-right">Volume ratio</th>
                    <th className="py-3 px-5 text-right">Volume z-score</th>
                    <th className="py-3 px-5 text-right">Obs / gaps</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--p-line)] font-mono-num">
                  {report.metrics.map((m) => (
                    <tr
                      key={m.cmcId}
                      className="hover:bg-[var(--p-elevated)] transition-colors"
                    >
                      <td className="py-3.5 px-5 font-sans">
                        <span className="font-medium text-[var(--p-ink)]">
                          {m.name}
                        </span>{" "}
                        <span className="font-mono-num text-[13px] text-[var(--p-muted)]">
                          {m.symbol} #{m.cmcId}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right text-[var(--p-muted)]">
                        {formatUsdCompact(m.startPriceUsd)}
                      </td>
                      <td className="py-3.5 px-5 text-right text-[var(--p-ink)]">
                        {formatUsdCompact(m.endPriceUsd)}
                      </td>
                      <td
                        className="py-3.5 px-5 text-right font-medium"
                        style={{
                          color:
                            Number(m.returnPct.value ?? 0) >= 0
                              ? "var(--p-pos)"
                              : "var(--p-neg)",
                        }}
                      >
                        {formatPct(m.returnPct.value)}
                      </td>
                      <td className="py-3.5 px-5 text-right text-[var(--p-muted)]">
                        {formatPct(m.marketCapChangePct.value)}
                      </td>
                      <td className="py-3.5 px-5 text-right text-[var(--p-ink)]">
                        {m.volumeRatio.value ? `${m.volumeRatio.value}x` : "—"}
                      </td>
                      <td
                        className="py-3.5 px-5 text-right"
                        style={{
                          color:
                            Math.abs(Number(m.volumeZScore.value ?? 0)) >= 2
                              ? "var(--p-neg)"
                              : "var(--p-ink)",
                        }}
                      >
                        {m.volumeZScore.value ? `${m.volumeZScore.value}σ` : "—"}
                      </td>
                      <td className="py-3.5 px-5 text-right text-[var(--p-muted)]">
                        {m.observationCount} / {m.missingCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {report.relativePerformance.length > 0 && (
            <section className="vm-panel p-6 space-y-4">
              <h3 className="font-display text-[20px] text-[var(--p-ink)] m-0">
                Relative performance spreads (Return A − Return B)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {report.relativePerformance.map((rel, idx) => (
                  <div
                    key={idx}
                    className="rounded-[4px] border border-[var(--p-line)] bg-[var(--p-bg)] px-4 py-3.5 text-[14px] font-mono-num flex items-center justify-between"
                  >
                    <span className="text-[var(--p-ink)]">
                      {rel.assetASymbol} vs {rel.assetBSymbol}
                    </span>
                    <span
                      className="font-medium"
                      style={{
                        color:
                          Number(rel.result.value ?? 0) >= 0
                            ? "var(--p-pos)"
                            : "var(--p-neg)",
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
            <section className="rounded-[6px] border border-[#d4b46a]/45 bg-[#d4b46a]/10 p-5 space-y-2">
              <h3 className="font-display text-[18px] text-[#e3c98a] m-0">
                Disclosed data notes and limitations
              </h3>
              <ul className="list-disc pl-5 space-y-1 text-[14px] text-[var(--p-ink)] m-0">
                {report.limitations.map((lim, i) => (
                  <li key={i}>{lim}</li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
