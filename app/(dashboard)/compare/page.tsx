"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { AlertTriangle, Loader2, Plus, X } from "lucide-react";
import { NormalizedComparisonChart } from "@/components/charts/normalized-comparison-chart";
import { formatIsoShort, formatPct, formatUsdCompact } from "@/components/ui/format";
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
    <div className="space-y-6">
      <section className="rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-mono uppercase tracking-wider text-sky-400">
              Deterministic Comparison
            </p>
            <h1 className="text-xl font-semibold text-slate-100">
              Multi-Asset Performance &amp; Spread Analysis
            </h1>
            <p className="text-xs text-slate-400">
              Select 2 to 5 assets by CoinMarketCap ID. Observations are aligned
              on UTC dates so mismatched windows are never silently compared.
            </p>
          </div>
          {report && <DataModeBadge mode={report.dataMode} />}
        </div>

        {/* Selected Chips + Period Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {selected.map((asset) => (
              <span
                key={asset.cmcId}
                className="inline-flex items-center gap-1.5 rounded-md border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-xs font-mono text-sky-200"
              >
                {asset.symbol}
                <span className="text-[10px] text-sky-400/80">
                  #{asset.cmcId}
                </span>
                {selected.length > 2 && (
                  <button
                    type="button"
                    onClick={() => removeAsset(asset.cmcId)}
                    className="hover:text-white"
                    aria-label={`Remove ${asset.symbol}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {PERIOD_OPTIONS.map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setPeriodDays(days)}
                className={`rounded px-2.5 py-1 text-xs font-mono transition-colors ${
                  periodDays === days
                    ? "bg-sky-500 text-slate-950 font-semibold"
                    : "border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
                }`}
              >
                {days}D
              </button>
            ))}
          </div>
        </div>

        {/* Add Asset Search */}
        {selected.length < 5 && (
          <div className="max-w-md space-y-2">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Add asset to compare (e.g. BNB, XRP, ADA, LINK, SUI)..."
              className="w-full rounded-md border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
            {searchTerm.trim().length > 0 && searchQuery.data?.data && (
              <div className="rounded-md border border-slate-700 bg-[#0b1120] p-2 space-y-1.5">
                {searchQuery.data.data.ambiguous && (
                  <p className="text-[11px] text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Multiple assets share this symbol — verify CMC ID before
                    adding.
                  </p>
                )}
                {searchQuery.data.data.candidates.map((c) => (
                  <button
                    key={c.cmcId}
                    type="button"
                    onClick={() => addAsset(c)}
                    className="w-full flex items-center justify-between rounded px-2 py-1.5 text-xs hover:bg-slate-800 text-left"
                  >
                    <span className="text-slate-100">
                      {c.name}{" "}
                      <span className="font-mono text-slate-400">
                        ({c.symbol})
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-sky-400">
                      <Plus className="h-3 w-3" /> CMC #{c.cmcId}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {compareMutation.isPending && (
        <div className="rounded-lg border border-slate-800 bg-[#111827] p-8 flex items-center justify-center gap-2 text-sm text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
          Aligning historical observations and computing returns...
        </div>
      )}

      {compareMutation.isError && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200">
          {(compareMutation.error as Error).message}
        </div>
      )}

      {report && (
        <>
          <NormalizedComparisonChart report={report} />

          <section className="rounded-lg border border-slate-800 bg-[#111827] overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-100">
                Reproducible Metrics Table ({report.periodDays}D Aligned Window)
              </h2>
              <span className="font-mono text-[11px] text-slate-400">
                {formatIsoShort(report.periodStart)} →{" "}
                {formatIsoShort(report.periodEnd)}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-[#0b1120] text-slate-400 font-mono text-[11px]">
                  <tr>
                    <th className="py-2.5 px-4">Asset</th>
                    <th className="py-2.5 px-4 text-right">Start Price</th>
                    <th className="py-2.5 px-4 text-right">End Price</th>
                    <th className="py-2.5 px-4 text-right">Return (%)</th>
                    <th className="py-2.5 px-4 text-right">Mkt Cap Δ</th>
                    <th className="py-2.5 px-4 text-right">Vol Ratio</th>
                    <th className="py-2.5 px-4 text-right">Vol Z-Score</th>
                    <th className="py-2.5 px-4 text-right">Obs / Gaps</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono">
                  {report.metrics.map((m) => (
                    <tr key={m.cmcId} className="hover:bg-slate-800/40">
                      <td className="py-2.5 px-4 font-sans">
                        <span className="font-medium text-slate-100">
                          {m.name}
                        </span>{" "}
                        <span className="font-mono text-slate-400">
                          {m.symbol} #{m.cmcId}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-300">
                        {formatUsdCompact(m.startPriceUsd)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-100">
                        {formatUsdCompact(m.endPriceUsd)}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-semibold ${
                          Number(m.returnPct.value ?? 0) >= 0
                            ? "text-emerald-400"
                            : "text-rose-400"
                        }`}
                      >
                        {formatPct(m.returnPct.value)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-300">
                        {formatPct(m.marketCapChangePct.value)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-300">
                        {m.volumeRatio.value ? `${m.volumeRatio.value}x` : "—"}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right ${
                          Math.abs(Number(m.volumeZScore.value ?? 0)) >= 2
                            ? "text-rose-400 font-semibold"
                            : "text-slate-300"
                        }`}
                      >
                        {m.volumeZScore.value ? `${m.volumeZScore.value}σ` : "—"}
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-400">
                        {m.observationCount} / {m.missingCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {report.relativePerformance.length > 0 && (
            <section className="rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-2.5">
              <h3 className="text-xs font-mono uppercase text-slate-400">
                Relative Performance Spreads (Return_A − Return_B)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {report.relativePerformance.map((rel, idx) => (
                  <div
                    key={idx}
                    className="rounded border border-slate-800 bg-[#0b1120] p-3 text-xs font-mono flex items-center justify-between"
                  >
                    <span className="text-slate-300">
                      {rel.assetASymbol} vs {rel.assetBSymbol}
                    </span>
                    <span
                      className={
                        Number(rel.result.value ?? 0) >= 0
                          ? "text-emerald-400 font-semibold"
                          : "text-rose-400 font-semibold"
                      }
                    >
                      {rel.result.value ?? "N/A"} pp
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {report.limitations.length > 0 && (
            <section className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 space-y-1.5">
              <h3 className="text-xs font-mono uppercase text-amber-400">
                Disclosed Data Notes &amp; Limitations
              </h3>
              <ul className="list-disc pl-4 space-y-1 text-xs text-slate-300">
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
