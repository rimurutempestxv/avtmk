import {
  fetchCmcGlobalMetrics,
  fetchCmcHistoricalQuotes,
  fetchCmcLatestQuotes,
  fetchCmcMarketListings,
  type CmcCallContext,
  type CmcCallMeta,
} from "@/src/integrations/cmc/client";
import { AppError } from "@/src/shared/errors";
import type {
  AssetQuote,
  DataMode,
  GlobalMarketSnapshot,
  HistoricalQuotePoint,
} from "@/src/shared/types";

export interface MarketOverviewPayload {
  global: GlobalMarketSnapshot;
  highlights: AssetQuote[];
  topGainers: AssetQuote[];
  topLosers: AssetQuote[];
  dataMode: DataMode;
  meta: {
    global: CmcCallMeta;
    listings: CmcCallMeta;
  };
}

export async function getMarketOverview(
  ctx?: CmcCallContext
): Promise<MarketOverviewPayload> {
  const [globalRes, listingsRes] = await Promise.all([
    fetchCmcGlobalMetrics(ctx),
    fetchCmcMarketListings({ start: 1, limit: 20 }, ctx),
  ]);

  const sortedBy24h = [...listingsRes.data].sort(
    (a, b) => (b.percentChange24h ?? -999) - (a.percentChange24h ?? -999)
  );

  const topGainers = sortedBy24h
    .filter((a) => (a.percentChange24h ?? 0) > 0)
    .slice(0, 4);
  const topLosers = [...sortedBy24h]
    .reverse()
    .filter((a) => (a.percentChange24h ?? 0) < 0)
    .slice(0, 4);

  return {
    global: globalRes.data,
    highlights: listingsRes.data.slice(0, 10),
    topGainers,
    topLosers,
    dataMode: globalRes.meta.dataMode,
    meta: {
      global: globalRes.meta,
      listings: listingsRes.meta,
    },
  };
}

export async function getMarketListings(
  params?: { start?: number; limit?: number },
  ctx?: CmcCallContext
): Promise<{ items: AssetQuote[]; meta: CmcCallMeta }> {
  const res = await fetchCmcMarketListings(params, ctx);
  return {
    items: res.data,
    meta: res.meta,
  };
}

export async function getAssetQuoteById(
  cmcId: number,
  ctx?: CmcCallContext
): Promise<{ quote: AssetQuote; meta: CmcCallMeta }> {
  const res = await fetchCmcLatestQuotes([cmcId], ctx);
  const quote = res.data.find((q) => q.cmcId === cmcId) ?? res.data[0];
  if (!quote) {
    throw new AppError({
      code: "ASSET_NOT_FOUND",
      message: `No quote available for CMC ID ${cmcId}.`,
    });
  }
  return { quote, meta: res.meta };
}

export async function getAssetHistoryById(
  params: { cmcId: number; days: number; interval?: "daily" | "hourly" },
  ctx?: CmcCallContext
): Promise<{ points: HistoricalQuotePoint[]; meta: CmcCallMeta }> {
  const res = await fetchCmcHistoricalQuotes(params, ctx);
  return {
    points: res.data,
    meta: res.meta,
  };
}
