"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { AlertTriangle, Loader2, Plus, X } from "lucide-react";
import { NormalizedComparisonChart } from "@/components/charts/normalized-comparison-chart";
import { VerityGlyph } from "@/components/layout/app-shell";
import {
  CompareButton,
  EvidenceButton,
  ResearchButton,
} from "@/components/ui/avt-action-buttons";
import {
  formatIsoShort,
  formatPct,
  formatUsdCompact,
} from "@/components/ui/format";
import { MagicCard } from "@/components/ui/magic-card";
import { SmoothInput } from "@/components/ui/smooth-input";
import { DataModeBadge } from "@/components/ui/status-badges";
import { TokenLogo } from "@/components/ui/token-logo";
import type { AssetSearchResult } from "@/src/modules/assets/resolver";
import type { AssetIdentity, ComparisonReport } from "@/src/shared/types";

const PERIOD_OPTIONS = [7, 30, 90, 180, 365];

const DEFAULT_SELECTED: AssetIdentity[] = [
  { cmcId: 1, name: "Bitcoin", symbol: "BTC", slug: "bitcoin", rank: 1, isActive: true },
  { cmcId: 1027, name: "Ethereum", symbol: "ETH", slug: "ethereum", rank: 2, isActive: true },
  { cmcId: 5426, name: "Solana", symbol: "SOL", slug: "solana", rank: 4, isActive: true },
];

function CompareWorkbench() {
  const searchParams = useSearchParams();
  const [selected, setSelected] = useState<AssetIdentity[]>(DEFAULT_SELECTED);
  const [periodDays, setPeriodDays] = useState<number>(30);
  const [searchTerm, setSearchTerm] = useState("");

  // Support deep links from VERA Autopilot (e.g. /compare?ids=1,1027,32196&days=90)
  const idsParam = searchParams.get("ids");
  const daysParam = searchParams.get("days");
  useEffect(() => {
    if (daysParam) {
      const parsedDays = Number(daysParam);
      if (PERIOD_OPTIONS.includes(parsedDays)) {
        setPeriodDays(parsedDays);
      }
    }
    if (!idsParam) return;
    const ids = idsParam
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0)
      .slice(0, 5);
    if (ids.length < 2) return;

    let cancelled = false;
    void Promise.all(
      ids.map(async (id) => {
        try {
          const res = await fetch(`/api/assets/${id}`);
          const json = await res.json();
          if (res.ok && json?.data?.asset) {
            return json.data.asset as AssetIdentity;
          }
        } catch {
          // ignore individual lookup error
        }
        return null;
      })
    ).then((resolved) => {
      if (cancelled) return;
      const valid = resolved.filter((a): a is AssetIdentity => Boolean(a));
      if (valid.length >= 2) {
        setSelected(valid);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [idsParam, daysParam]);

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
            <VerityGlyph size={26} />
          </div>
          {report && <DataModeBadge mode={report.dataMode} />}
        </div>
        <h1>Compare Coins Side by Side</h1>
        <p className="intro">
          Pick 2 to 5 coins to see which one actually grew more over the same
          week, month, or year, all lined up on the exact same dates.
        </p>
        <div className="actions">
          <ResearchButton
            href={`/research?q=${encodeURIComponent(
              `Compare ${selected.map((a) => a.symbol).join(", ")} over the last ${periodDays} days in plain English.`
            )}`}
            size="md"
          >
            Ask AVT to Explain
          </ResearchButton>
          <EvidenceButton
            href="/evidence"
            size="md"
            label="Evidence"
            backLabel="View proofs"
          />
        </div>
      </header>

      <div className="wrap space-y-6">
        <MagicCard>
          <div className="p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                {selected.map((asset) => (
                  <span
                    key={asset.cmcId}
                    className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-[13px] font-mono-num text-[var(--ink)]"
                  >
                    <TokenLogo cmcId={asset.cmcId} symbol={asset.symbol} size={18} />
                    {asset.symbol} #{asset.cmcId}
                    {selected.length > 2 && (
                      <button
                        type="button"
                        onClick={() => removeAsset(asset.cmcId)}
                        className="text-[var(--muted)] hover:text-[var(--ink)] bg-transparent border-0 p-0 cursor-pointer"
                        aria-label={`Remove ${asset.symbol}`}
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {PERIOD_OPTIONS.map((days) => (
                  <CompareButton
                    key={days}
                    onClick={() => setPeriodDays(days)}
                    active={periodDays === days}
                    size="sm"
                    showIcon={false}
                    className="font-mono-num"
                  >
                    {days}d
                  </CompareButton>
                ))}
              </div>
            </div>

            {selected.length < 5 && (
              <div className="max-w-md space-y-1.5">
                <label
                  htmlFor="compare-add-asset"
                  className="block text-[13px] font-medium text-[var(--muted-dark)]"
                >
                  Add an asset to compare ({selected.length} of 5 selected)
                </label>
                <SmoothInput
                  id="compare-add-asset"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="BNB, XRP, ADA, LINK, or SUI"
                  wrapperClassName="px-4 py-3"
                />
                {searchTerm.trim().length > 0 && searchQuery.data?.data && (
                  <div className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-2.5 space-y-1.5 shadow-md">
                    {searchQuery.data.data.ambiguous && (
                      <p className="text-[12px] text-[var(--warn)] flex items-center gap-1.5 m-0 px-2 py-1">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        Multiple assets share this ticker. Verify the CMC ID.
                      </p>
                    )}
                    {searchQuery.data.data.candidates.map((c) => (
                      <button
                        key={c.cmcId}
                        type="button"
                        onClick={() => addAsset(c)}
                        className="w-full flex items-center justify-between rounded-[12px] px-3 py-2 text-[14px] hover:bg-[var(--surface-muted)] text-left bg-transparent border-0 cursor-pointer"
                      >
                        <span className="text-[var(--ink)]">
                          {c.name}{" "}
                          <span className="font-mono-num text-[12px] text-[var(--muted)]">
                            ({c.symbol})
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono-num text-[12px] text-[var(--accent)]">
                          <Plus className="h-3.5 w-3.5" /> CMC #{c.cmcId}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </MagicCard>

        {compareMutation.isPending && (
          <MagicCard>
            <div className="p-10 flex items-center justify-center gap-2.5 text-[14px] text-[var(--muted)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
              Aligning UTC historical series and computing returns…
            </div>
          </MagicCard>
        )}

        {compareMutation.isError && (
          <div
            role="alert"
            className="rounded-[20px] border border-rose-500/30 bg-rose-500/10 p-4 text-[14px] text-rose-700 dark:text-rose-300"
          >
            {(compareMutation.error as Error).message}
          </div>
        )}

        {report && (
          <>
            <NormalizedComparisonChart report={report} />

            <MagicCard>
              <div className="px-6 py-4 border-b border-[var(--border-soft)] flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-[17px] font-semibold text-[var(--ink)] m-0">
                  Side-by-Side Results ({report.periodDays} days)
                </h2>
                <span className="font-mono-num text-[12px] text-[var(--muted)]">
                  {formatIsoShort(report.periodStart)} →{" "}
                  {formatIsoShort(report.periodEnd)}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[14px]">
                  <thead>
                    <tr className="border-b border-[var(--border-soft)] bg-[var(--surface-muted)]/60 text-[12px] text-[var(--muted)] font-medium">
                      <th className="py-3 px-6">Coin</th>
                      <th className="py-3 px-4 text-right">Start Price</th>
                      <th className="py-3 px-4 text-right">End Price</th>
                      <th className="py-3 px-4 text-right">Total Gain</th>
                      <th className="py-3 px-4 text-right">Size Change</th>
                      <th className="py-3 px-4 text-right">Trading Activity</th>
                      <th className="py-3 px-4 text-right">Unusual Trading</th>
                      <th className="py-3 px-6 text-right">Days Checked</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-soft)] font-mono-num">
                    {report.metrics.map((m) => (
                      <tr
                        key={m.cmcId}
                        className="hover:bg-[var(--surface-muted)]/50"
                      >
                        <td className="py-3.5 px-6 font-sans">
                          <span className="inline-flex items-center gap-2">
                            <TokenLogo cmcId={m.cmcId} symbol={m.symbol} size={22} />
                            <span>
                              <span className="font-medium text-[var(--ink)]">
                                {m.name}
                              </span>{" "}
                              <span className="font-mono-num text-[12px] text-[var(--muted)]">
                                {m.symbol} #{m.cmcId}
                              </span>
                            </span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right text-[var(--muted-dark)]">
                          {formatUsdCompact(m.startPriceUsd)}
                        </td>
                        <td className="py-3.5 px-4 text-right text-[var(--ink)]">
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
                        <td className="py-3.5 px-4 text-right text-[var(--muted-dark)]">
                          {formatPct(m.marketCapChangePct.value)}
                        </td>
                        <td className="py-3.5 px-4 text-right text-[var(--ink)]">
                          {m.volumeRatio.value ? `${m.volumeRatio.value}x` : "N/A"}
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
                            : "N/A"}
                        </td>
                        <td className="py-3.5 px-6 text-right text-[var(--muted)]">
                          {m.observationCount} / {m.missingCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </MagicCard>

            {report.relativePerformance.length > 0 && (
              <MagicCard>
                <div className="p-6 space-y-4">
                  <h3 className="font-display text-[17px] font-semibold text-[var(--ink)] m-0">
                    Head-to-Head Difference (Who Won &amp; By How Much)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {report.relativePerformance.map((rel, idx) => (
                      <div
                        key={idx}
                        className="rounded-[14px] border border-[var(--border-soft)] bg-[var(--surface-muted)]/60 px-4 py-3 text-[14px] font-mono-num flex items-center justify-between"
                      >
                        <span className="text-[var(--ink)]">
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
                </div>
              </MagicCard>
            )}

            {report.limitations.length > 0 && (
              <section className="rounded-[20px] border border-amber-500/30 bg-amber-500/10 p-5 space-y-2">
                <h3 className="text-[15px] font-semibold text-amber-800 dark:text-amber-300 m-0">
                  Disclosed data notes and limitations
                </h3>
                <ul className="list-disc pl-5 space-y-1 text-[14px] text-[var(--ink)] m-0">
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

export default function ComparePage() {
  return (
    <Suspense
      fallback={
        <div className="wrap hero text-[15px] text-[var(--muted)]">
          Loading comparison workbench...
        </div>
      }
    >
      <CompareWorkbench />
    </Suspense>
  );
}
