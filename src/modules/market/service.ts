import {
  fetchCmcFearAndGreed,
  fetchCmcGlobalMetrics,
  fetchCmcHistoricalQuotes,
  fetchCmcLatestQuotes,
  fetchCmcMarketListings,
  fetchCmcOhlcvHistorical,
  type CmcCallContext,
  type CmcCallMeta,
} from "@/src/integrations/cmc/client";
import { AppError } from "@/src/shared/errors";
import type {
  AssetQuote,
  DataMode,
  FearAndGreedSnapshot,
  GlobalMarketSnapshot,
  HistoricalQuotePoint,
} from "@/src/shared/types";

export interface MarketOverviewPayload {
  global: GlobalMarketSnapshot;
  fearAndGreed: FearAndGreedSnapshot | null;
  highlights: AssetQuote[];
  bubbleTokens: AssetQuote[];
  topGainers: AssetQuote[];
  topLosers: AssetQuote[];
  dataMode: DataMode;
  meta: {
    global: CmcCallMeta;
    listings: CmcCallMeta;
  };
}

const STABLECOIN_SYMBOLS = new Set([
  "USDT",
  "USDC",
  "DAI",
  "USDE",
  "FDUSD",
  "PYUSD",
  "TUSD",
  "USDD",
  "USDS",
  "BUSD",
  "RLUSD",
  "USD1",
  "USDG",
  "FRAX",
  "CRVUSD",
  "GUSD",
  "USDP",
  "EURC",
]);

const HYPE_CMC_ID = 32196;

function isStablecoin(asset: AssetQuote): boolean {
  return STABLECOIN_SYMBOLS.has(asset.symbol.toUpperCase());
}

export async function getMarketOverview(
  ctx?: CmcCallContext
): Promise<MarketOverviewPayload> {
  // Fetch top 100 liquid assets by market cap (1 CMC credit) so Top 5 24h Gainers / Decliners
  // reflect true market-wide pumps & dumps and major MC tokens (including HYPE) are covered.
  const [globalRes, listingsRes, fgRes] = await Promise.all([
    fetchCmcGlobalMetrics(ctx),
    fetchCmcMarketListings({ start: 1, limit: 100 }, ctx),
    fetchCmcFearAndGreed(ctx).catch(() => null),
  ]);

  const nonStableListings = listingsRes.data.filter((a) => !isStablecoin(a));

  // Top 5 that pumped the most in the last 24h (highest positive % first)
  const topGainers = [...nonStableListings]
    .filter((a) => a.percentChange24h !== null && a.percentChange24h > 0)
    .sort((a, b) => (b.percentChange24h ?? 0) - (a.percentChange24h ?? 0))
    .slice(0, 5);

  // Top 5 that dumped the most in the last 24h (steepest negative % first)
  const topLosers = [...nonStableListings]
    .filter((a) => a.percentChange24h !== null && a.percentChange24h < 0)
    .sort((a, b) => (a.percentChange24h ?? 0) - (b.percentChange24h ?? 0))
    .slice(0, 5);

  // Build Market Bubbles set: BTC, ETH, HYPE + top largest non-stablecoin tokens by market cap
  const sortedByMc = [...nonStableListings].sort(
    (a, b) => Number(b.marketCapUsd ?? 0) - Number(a.marketCapUsd ?? 0)
  );

  let hypeQuote =
    sortedByMc.find(
      (a) => a.cmcId === HYPE_CMC_ID || a.symbol.toUpperCase() === "HYPE"
    ) ?? null;

  if (!hypeQuote) {
    try {
      const hypeRes = await fetchCmcLatestQuotes([HYPE_CMC_ID], ctx);
      hypeQuote = hypeRes.data[0] ?? null;
    } catch {
      hypeQuote = null;
    }
  }

  const bubbleMap = new Map<number, AssetQuote>();
  // Anchor BTC, ETH, HYPE first, then fill with largest MC tokens up to 9 bubbles
  const btc = sortedByMc.find((a) => a.cmcId === 1 || a.symbol === "BTC");
  const eth = sortedByMc.find((a) => a.cmcId === 1027 || a.symbol === "ETH");
  if (btc) bubbleMap.set(btc.cmcId, btc);
  if (eth) bubbleMap.set(eth.cmcId, eth);
  if (hypeQuote) bubbleMap.set(hypeQuote.cmcId, hypeQuote);

  for (const token of sortedByMc) {
    if (bubbleMap.size >= 20) break;
    if (!bubbleMap.has(token.cmcId)) {
      bubbleMap.set(token.cmcId, token);
    }
  }

  // Sort final bubble list by market cap descending (keeps sizing proportions intuitive)
  const bubbleTokens = Array.from(bubbleMap.values()).sort(
    (a, b) => Number(b.marketCapUsd ?? 0) - Number(a.marketCapUsd ?? 0)
  );

  return {
    global: globalRes.data,
    fearAndGreed: fgRes?.data ?? null,
    highlights: listingsRes.data.slice(0, 20),
    bubbleTokens,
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
  if ((params.interval ?? "daily") === "daily") {
    try {
      const ohlcv = await fetchCmcOhlcvHistorical(
        { cmcId: params.cmcId, days: params.days },
        ctx
      );
      if (ohlcv.data.length >= 2) {
        return {
          points: ohlcv.data,
          meta: ohlcv.meta,
        };
      }
    } catch {
      // Fall back to standard historical quotes below if OHLCV is unavailable for this coin
    }
  }
  const res = await fetchCmcHistoricalQuotes(params, ctx);
  return {
    points: res.data,
    meta: res.meta,
  };
}
