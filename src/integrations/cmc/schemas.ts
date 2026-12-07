import { z } from "zod";
import type {
  AssetIdentity,
  AssetQuote,
  DataMode,
  GlobalMarketSnapshot,
  HistoricalQuotePoint,
} from "@/src/shared/types";

export const cmcStatusSchema = z.object({
  timestamp: z.string(),
  error_code: z.number(),
  error_message: z.string().nullable().optional(),
  elapsed: z.number().optional(),
  credit_count: z.number().nullable().optional(),
});

const cmcMapItemSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  symbol: z.string(),
  slug: z.string(),
  rank: z.number().int().nullable().optional(),
  is_active: z.union([z.number(), z.boolean()]).optional(),
});

export const cmcMapResponseSchema = z.object({
  status: cmcStatusSchema,
  data: z.array(cmcMapItemSchema),
});

const cmcUsdQuoteSchema = z.object({
  price: z.number().nullable().optional(),
  volume_24h: z.number().nullable().optional(),
  volume_change_24h: z.number().nullable().optional(),
  market_cap: z.number().nullable().optional(),
  market_cap_dominance: z.number().nullable().optional(),
  percent_change_1h: z.number().nullable().optional(),
  percent_change_24h: z.number().nullable().optional(),
  percent_change_7d: z.number().nullable().optional(),
  percent_change_30d: z.number().nullable().optional(),
  percent_change_60d: z.number().nullable().optional(),
  percent_change_90d: z.number().nullable().optional(),
  last_updated: z.string().optional(),
});

const cmcQuoteAssetSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  symbol: z.string(),
  slug: z.string().optional(),
  cmc_rank: z.number().int().nullable().optional(),
  tags: z.array(z.union([z.string(), z.object({ slug: z.string() })])).optional(),
  last_updated: z.string().optional(),
  quote: z.object({
    USD: cmcUsdQuoteSchema.optional(),
  }),
});

export const cmcQuotesLatestResponseSchema = z.object({
  status: cmcStatusSchema,
  data: z.record(z.string(), z.union([cmcQuoteAssetSchema, z.array(cmcQuoteAssetSchema)])),
});

export const cmcListingsLatestResponseSchema = z.object({
  status: cmcStatusSchema,
  data: z.array(cmcQuoteAssetSchema),
});

const cmcHistoricalPointSchema = z.object({
  timestamp: z.string(),
  quote: z.object({
    USD: z
      .object({
        price: z.number().nullable().optional(),
        volume_24h: z.number().nullable().optional(),
        market_cap: z.number().nullable().optional(),
        timestamp: z.string().optional(),
      })
      .optional(),
  }),
});

const cmcHistoricalAssetSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().optional(),
  symbol: z.string().optional(),
  quotes: z.array(cmcHistoricalPointSchema),
});

export const cmcQuotesHistoricalResponseSchema = z.object({
  status: cmcStatusSchema,
  data: z.union([
    cmcHistoricalAssetSchema,
    z.record(z.string(), cmcHistoricalAssetSchema),
  ]),
});

export const cmcGlobalMetricsResponseSchema = z.object({
  status: cmcStatusSchema,
  data: z.object({
    active_cryptocurrencies: z.number().int().nullable().optional(),
    btc_dominance: z.number().nullable().optional(),
    eth_dominance: z.number().nullable().optional(),
    last_updated: z.string().optional(),
    quote: z.object({
      USD: z
        .object({
          total_market_cap: z.number().nullable().optional(),
          total_volume_24h: z.number().nullable().optional(),
          total_market_cap_yesterday_percentage_change: z
            .number()
            .nullable()
            .optional(),
          last_updated: z.string().optional(),
        })
        .optional(),
    }),
  }),
});

function toDecimalString(v: number | null | undefined): string | null {
  if (v === null || v === undefined || !Number.isFinite(v)) {
    return null;
  }
  return String(v);
}

export function normaliseCmcMapItems(
  items: z.infer<typeof cmcMapItemSchema>[]
): AssetIdentity[] {
  return items.map((item) => ({
    cmcId: item.id,
    name: item.name,
    symbol: item.symbol.toUpperCase(),
    slug: item.slug,
    rank: item.rank ?? null,
    isActive: item.is_active === undefined ? true : Boolean(item.is_active),
  }));
}

export function normaliseCmcQuoteAsset(
  raw: z.infer<typeof cmcQuoteAssetSchema>,
  retrievedAt: string,
  statusTimestamp: string,
  dataMode: DataMode = "LIVE"
): AssetQuote {
  const usd = raw.quote.USD;
  const tags = raw.tags
    ?.map((t) => (typeof t === "string" ? t : t.slug))
    .filter((t): t is string => Boolean(t));

  return {
    cmcId: raw.id,
    name: raw.name,
    symbol: raw.symbol.toUpperCase(),
    slug: raw.slug,
    rank: raw.cmc_rank ?? null,
    priceUsd: toDecimalString(usd?.price),
    marketCapUsd: toDecimalString(usd?.market_cap),
    volume24hUsd: toDecimalString(usd?.volume_24h),
    volumeChange24h: usd?.volume_change_24h ?? null,
    marketCapDominance: usd?.market_cap_dominance ?? null,
    percentChange1h: usd?.percent_change_1h ?? null,
    percentChange24h: usd?.percent_change_24h ?? null,
    percentChange7d: usd?.percent_change_7d ?? null,
    percentChange30d: usd?.percent_change_30d ?? null,
    percentChange60d: usd?.percent_change_60d ?? null,
    percentChange90d: usd?.percent_change_90d ?? null,
    tags: tags ?? [],
    quoteTimestamp: usd?.last_updated ?? raw.last_updated ?? statusTimestamp,
    retrievedAt,
    source: "coinmarketcap",
    dataMode,
  };
}

export function normaliseCmcHistoricalPoints(
  cmcId: number,
  points: z.infer<typeof cmcHistoricalPointSchema>[],
  retrievedAt: string,
  dataMode: DataMode = "LIVE"
): HistoricalQuotePoint[] {
  return points
    .map((p) => {
      const usd = p.quote.USD;
      return {
        cmcId,
        timestamp: usd?.timestamp ?? p.timestamp,
        priceUsd: toDecimalString(usd?.price),
        volume24hUsd: toDecimalString(usd?.volume_24h),
        marketCapUsd: toDecimalString(usd?.market_cap),
        retrievedAt,
        source: "coinmarketcap" as const,
        dataMode,
      };
    })
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
}

export function normaliseCmcGlobalMetrics(
  raw: z.infer<typeof cmcGlobalMetricsResponseSchema>,
  retrievedAt: string,
  dataMode: DataMode = "LIVE"
): GlobalMarketSnapshot {
  const usd = raw.data.quote.USD;
  return {
    totalMarketCapUsd: toDecimalString(usd?.total_market_cap),
    totalVolume24hUsd: toDecimalString(usd?.total_volume_24h),
    btcDominance: raw.data.btc_dominance ?? null,
    ethDominance: raw.data.eth_dominance ?? null,
    activeCryptocurrencies: raw.data.active_cryptocurrencies ?? null,
    totalMarketCapChange24h:
      usd?.total_market_cap_yesterday_percentage_change ?? null,
    quoteTimestamp:
      usd?.last_updated ?? raw.data.last_updated ?? raw.status.timestamp,
    retrievedAt,
    source: "coinmarketcap",
    dataMode,
  };
}
