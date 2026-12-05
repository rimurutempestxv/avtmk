import Decimal from "decimal.js";
import { getServerEnv } from "@/src/config/env";
import {
  fetchCmcHistoricalQuotes,
  type CmcCallContext,
} from "@/src/integrations/cmc/client";
import {
  calculateMarketCapChange,
  calculatePercentageReturn,
  calculateRelativePerformance,
  calculateVolumeChange,
  calculateVolumeRatio,
  calculateZScore,
} from "@/src/modules/analytics/calculations";
import { resolveAssetById } from "@/src/modules/assets/resolver";
import { AppError } from "@/src/shared/errors";
import type {
  AssetComparisonMetricRow,
  AssetIdentity,
  ComparisonReport,
  ComparisonSeriesPoint,
  DataMode,
  HistoricalQuotePoint,
} from "@/src/shared/types";

function utcDayKey(iso: string): string {
  return iso.slice(0, 10);
}

export async function compareAssetsByIds(
  params: { cmcIds: number[]; periodDays: number },
  ctx?: CmcCallContext
): Promise<ComparisonReport> {
  const env = getServerEnv();
  const uniqueIds = Array.from(new Set(params.cmcIds));

  if (uniqueIds.length < 2) {
    throw new AppError({
      code: "VALIDATION_ERROR",
      message: "Select at least 2 distinct assets to compare.",
    });
  }
  if (uniqueIds.length > env.MAX_RESEARCH_ASSETS) {
    throw new AppError({
      code: "VALIDATION_ERROR",
      message: `You can compare at most ${env.MAX_RESEARCH_ASSETS} assets at once.`,
    });
  }
  if (
    !Number.isInteger(params.periodDays) ||
    params.periodDays < 2 ||
    params.periodDays > env.MAX_RESEARCH_PERIOD_DAYS
  ) {
    throw new AppError({
      code: "VALIDATION_ERROR",
      message: `Period must be between 2 and ${env.MAX_RESEARCH_PERIOD_DAYS} days.`,
    });
  }

  // 1. Resolve identities & fetch historical quotes in parallel
  const assets: AssetIdentity[] = [];
  const historyByAsset = new Map<number, HistoricalQuotePoint[]>();
  const evidence: ComparisonReport["evidence"] = [];
  const limitations: string[] = [];
  let dataMode: DataMode = "LIVE";

  const fetched = await Promise.all(
    uniqueIds.map(async (cmcId) => {
      const [resolved, hist] = await Promise.all([
        resolveAssetById(cmcId, ctx),
        fetchCmcHistoricalQuotes(
          { cmcId, days: params.periodDays, interval: "daily" },
          ctx
        ),
      ]);
      return { cmcId, asset: resolved.asset, hist };
    })
  );

  for (const item of fetched) {
    assets.push(item.asset);
    historyByAsset.set(item.cmcId, item.hist.data);

    if (item.hist.meta.dataMode === "DEMO_FIXTURE") {
      dataMode = "DEMO_FIXTURE";
    }

    evidence.push({
      id: `ev_hist_${item.cmcId}_${params.periodDays}d`,
      endpoint: item.hist.meta.endpoint,
      assetCmcId: item.cmcId,
      retrievedAt: item.hist.meta.retrievedAt,
      sourceTimestamp: item.hist.meta.sourceTimestamp,
      dataMode: item.hist.meta.dataMode,
    });
  }

  if (dataMode === "DEMO_FIXTURE") {
    limitations.push(
      "Running in Demo Fixture Mode (no live CMC_API_KEY configured). Values are deterministic fixtures for workflow verification, not live market prices."
    );
  }

  // 2. Align observations across assets by UTC day so windows are strictly comparable
  const dayMaps = new Map<number, Map<string, HistoricalQuotePoint>>();
  const allDays = new Set<string>();

  for (const asset of assets) {
    const map = new Map<string, HistoricalQuotePoint>();
    const pts = historyByAsset.get(asset.cmcId) ?? [];
    for (const p of pts) {
      const key = utcDayKey(p.timestamp);
      map.set(key, p);
      allDays.add(key);
    }
    dayMaps.set(asset.cmcId, map);
  }

  const sortedDays = Array.from(allDays).sort();
  // Common days where ALL assets have a valid price observation
  const commonDays = sortedDays.filter((day) =>
    assets.every((a) => {
      const pt = dayMaps.get(a.cmcId)?.get(day);
      return Boolean(pt && pt.priceUsd !== null);
    })
  );

  if (commonDays.length < 2) {
    limitations.push(
      "Fewer than 2 overlapping timestamped observations were available across all selected assets; comparable returns could not be computed."
    );
  }

  const alignedStartDay = commonDays[0] ?? sortedDays[0] ?? new Date().toISOString().slice(0, 10);
  const alignedEndDay = commonDays.at(-1) ?? sortedDays.at(-1) ?? new Date().toISOString().slice(0, 10);
  const periodStart = `${alignedStartDay}T00:00:00.000Z`;
  const periodEnd = `${alignedEndDay}T00:00:00.000Z`;

  if (commonDays.length < sortedDays.length) {
    limitations.push(
      `Disclosed timestamp gaps: ${sortedDays.length - commonDays.length} day(s) had missing observations for one or more assets. Returns are calculated strictly over the overlapping window (${alignedStartDay} to ${alignedEndDay}).`
    );
  }

  // 3. Compute deterministic metrics per asset over the aligned window
  const metrics: AssetComparisonMetricRow[] = [];

  for (const asset of assets) {
    const evId = `ev_hist_${asset.cmcId}_${params.periodDays}d`;
    const map = dayMaps.get(asset.cmcId) ?? new Map<string, HistoricalQuotePoint>();

    const startPt = map.get(alignedStartDay) ?? null;
    const endPt = map.get(alignedEndDay) ?? null;

    const windowPoints = commonDays
      .map((d) => map.get(d))
      .filter((p): p is HistoricalQuotePoint => Boolean(p));

    const prevPt = windowPoints.length >= 2 ? windowPoints[windowPoints.length - 2] : null;
    const baselineVolumes = windowPoints.slice(0, -1).map((p) => p.volume24hUsd);

    const returnPct = calculatePercentageReturn({
      startPrice: startPt?.priceUsd,
      endPrice: endPt?.priceUsd,
      periodStart: startPt?.timestamp ?? periodStart,
      periodEnd: endPt?.timestamp ?? periodEnd,
      evidenceIds: [evId],
    });
    returnPct.assetCmcId = asset.cmcId;
    returnPct.assetSymbol = asset.symbol;

    const volumeChangePct = calculateVolumeChange({
      previousVolume: prevPt?.volume24hUsd,
      currentVolume: endPt?.volume24hUsd,
      periodStart: prevPt?.timestamp ?? periodStart,
      periodEnd: endPt?.timestamp ?? periodEnd,
      evidenceIds: [evId],
    });
    volumeChangePct.assetCmcId = asset.cmcId;
    volumeChangePct.assetSymbol = asset.symbol;

    const volumeRatio = calculateVolumeRatio({
      currentVolume: endPt?.volume24hUsd,
      historicalVolumes: baselineVolumes,
      periodStart,
      periodEnd,
      evidenceIds: [evId],
    });
    volumeRatio.assetCmcId = asset.cmcId;
    volumeRatio.assetSymbol = asset.symbol;

    const marketCapChangePct = calculateMarketCapChange({
      startMarketCap: startPt?.marketCapUsd,
      endMarketCap: endPt?.marketCapUsd,
      periodStart: startPt?.timestamp ?? periodStart,
      periodEnd: endPt?.timestamp ?? periodEnd,
      evidenceIds: [evId],
    });
    marketCapChangePct.assetCmcId = asset.cmcId;
    marketCapChangePct.assetSymbol = asset.symbol;

    const volumeZScore = calculateZScore({
      observation: endPt?.volume24hUsd,
      baseline: baselineVolumes,
      periodStart,
      periodEnd,
      evidenceIds: [evId],
    });
    volumeZScore.assetCmcId = asset.cmcId;
    volumeZScore.assetSymbol = asset.symbol;

    const missingCount = sortedDays.length - map.size;
    if (missingCount > 0) {
      limitations.push(
        `${asset.symbol} (CMC ID ${asset.cmcId}) is missing ${missingCount} observation(s) in the requested ${params.periodDays}-day window.`
      );
    }

    metrics.push({
      cmcId: asset.cmcId,
      symbol: asset.symbol,
      name: asset.name,
      startTimestamp: startPt?.timestamp ?? null,
      endTimestamp: endPt?.timestamp ?? null,
      startPriceUsd: startPt?.priceUsd ?? null,
      endPriceUsd: endPt?.priceUsd ?? null,
      returnPct,
      volumeChangePct,
      volumeRatio,
      marketCapChangePct,
      volumeZScore,
      observationCount: map.size,
      missingCount: Math.max(0, missingCount),
    });
  }

  // 4. Pairwise relative performance (anchor first asset vs each other asset)
  const relativePerformance: ComparisonReport["relativePerformance"] = [];
  const anchor = metrics[0];
  if (anchor) {
    for (let i = 1; i < metrics.length; i++) {
      const peer = metrics[i]!;
      const rel = calculateRelativePerformance({
        returnA: anchor.returnPct.value,
        returnB: peer.returnPct.value,
        periodStart,
        periodEnd,
        evidenceIds: [
          ...anchor.returnPct.evidenceIds,
          ...peer.returnPct.evidenceIds,
        ],
      });
      relativePerformance.push({
        assetASymbol: anchor.symbol,
        assetBSymbol: peer.symbol,
        result: rel,
      });
    }
  }

  // 5. Build normalized performance chart series (rebased to 100 at alignedStartDay)
  const basePrices = new Map<number, Decimal>();
  for (const m of metrics) {
    if (m.startPriceUsd) {
      const d = new Decimal(m.startPriceUsd);
      if (d.gt(0)) {
        basePrices.set(m.cmcId, d);
      }
    }
  }

  const normalizedSeries: ComparisonSeriesPoint[] = sortedDays.map((day) => {
    const values: Record<string, number | null> = {};
    const pricesUsd: Record<string, string | null> = {};

    for (const asset of assets) {
      const pt = dayMaps.get(asset.cmcId)?.get(day);
      const base = basePrices.get(asset.cmcId);
      pricesUsd[asset.symbol] = pt?.priceUsd ?? null;

      if (pt?.priceUsd && base) {
        const idx = new Decimal(pt.priceUsd).div(base).times(100);
        values[asset.symbol] = Number(idx.toFixed(2));
      } else {
        values[asset.symbol] = null;
      }
    }

    return {
      timestamp: `${day}T00:00:00.000Z`,
      values,
      pricesUsd,
    };
  });

  return {
    currency: "USD",
    periodDays: params.periodDays,
    periodStart,
    periodEnd,
    assets,
    metrics,
    relativePerformance,
    normalizedSeries,
    limitations,
    evidence,
    dataMode,
    generatedAt: new Date().toISOString(),
  };
}
