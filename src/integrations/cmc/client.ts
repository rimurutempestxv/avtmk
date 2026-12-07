import { z } from "zod";
import { getServerEnv } from "@/src/config/env";
import { prisma } from "@/src/db/prisma";
import {
  CMC_ALLOWED_ENDPOINT_SET,
  CMC_ENDPOINTS,
  type CmcEndpoint,
} from "@/src/integrations/cmc/endpoints";
import {
  getFixtureGlobalMetrics,
  getFixtureHistoricalQuotes,
  getFixtureMap,
  getFixtureQuotes,
} from "@/src/integrations/cmc/fixtures";
import {
  cmcGlobalMetricsResponseSchema,
  cmcListingsLatestResponseSchema,
  cmcMapResponseSchema,
  cmcQuotesHistoricalResponseSchema,
  cmcQuotesLatestResponseSchema,
  normaliseCmcGlobalMetrics,
  normaliseCmcHistoricalPoints,
  normaliseCmcMapItems,
  normaliseCmcQuoteAsset,
} from "@/src/integrations/cmc/schemas";
import { appCache } from "@/src/shared/cache";
import { AppError } from "@/src/shared/errors";
import { logger } from "@/src/shared/logger";
import type {
  AssetContractInfo,
  AssetIdentity,
  AssetProfileInfo,
  AssetQuote,
  CmcCategoryItem,
  DataMode,
  FearAndGreedSnapshot,
  GlobalMarketSnapshot,
  HistoricalQuotePoint,
  TrendingRadarPayload,
} from "@/src/shared/types";

export interface CmcCallContext {
  researchJobId?: string;
  callCounter?: { count: number; max: number };
}

export interface CmcCallMeta {
  endpoint: string;
  requestParams: Record<string, unknown>;
  retrievedAt: string;
  sourceTimestamp: string | null;
  credits: number | null;
  cacheHit: boolean;
  dataMode: DataMode;
}

export interface CmcResponseWithMeta<T> {
  data: T;
  meta: CmcCallMeta;
}

function shouldUseFixtureMode(): boolean {
  const env = getServerEnv();
  const hasKey = Boolean(env.CMC_API_KEY && env.CMC_API_KEY.trim().length > 0);
  if (hasKey) return false;
  // Allow clearly-labeled demo fixtures in development or when explicitly enabled
  return env.ENABLE_DEMO_MODE || env.NODE_ENV !== "production";
}

function assertCallBudget(ctx?: CmcCallContext): void {
  if (!ctx?.callCounter) return;
  if (ctx.callCounter.count >= ctx.callCounter.max) {
    throw new AppError({
      code: "RESEARCH_LIMIT_EXCEEDED",
      message: `CoinMarketCap call limit (${ctx.callCounter.max}) exceeded for this research job.`,
      retryable: false,
    });
  }
  ctx.callCounter.count += 1;
}

async function recordUsageLog(params: {
  endpoint: string;
  statusCode: number | null;
  durationMs: number;
  credits?: number | null;
  researchJobId?: string;
  errorCode?: string;
}): Promise<void> {
  const env = getServerEnv();
  if (!env.DATABASE_URL) return;

  try {
    await prisma.apiUsageLog.create({
      data: {
        provider: "COINMARKETCAP",
        endpoint: params.endpoint,
        statusCode: params.statusCode,
        durationMs: params.durationMs,
        credits: params.credits ?? null,
        researchJobId: params.researchJobId ?? null,
        errorCode: params.errorCode ?? null,
      },
    });
  } catch (err) {
    logger.warn("Failed to persist ApiUsageLog", {
      endpoint: params.endpoint,
      reason: err instanceof Error ? err.message : "unknown",
    });
  }
}

async function rawCmcGet<TSchema extends z.ZodTypeAny>(params: {
  endpoint: CmcEndpoint;
  query: Record<string, string | number | undefined>;
  schema: TSchema;
  ctx?: CmcCallContext;
}): Promise<{ parsed: z.infer<TSchema>; credits: number | null }> {
  const env = getServerEnv();

  if (!CMC_ALLOWED_ENDPOINT_SET.has(params.endpoint)) {
    throw new AppError({
      code: "VALIDATION_ERROR",
      message: `Disallowed CoinMarketCap endpoint: ${params.endpoint}`,
      retryable: false,
    });
  }

  const apiKey = env.CMC_API_KEY?.trim();
  if (!apiKey) {
    throw new AppError({
      code: "CMC_UNAVAILABLE",
      message:
        "CoinMarketCap API key is not configured on the server. Set CMC_API_KEY or enable ENABLE_DEMO_MODE=true.",
      retryable: false,
    });
  }

  assertCallBudget(params.ctx);

  const url = new URL(params.endpoint, env.CMC_BASE_URL);
  for (const [k, v] of Object.entries(params.query)) {
    if (v !== undefined && v !== "") {
      url.searchParams.set(k, String(v));
    }
  }

  const maxAttempts = 2;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const start = Date.now();
    try {
      const res = await fetch(url.toString(), {
        method: "GET",
        headers: {
          "X-CMC_PRO_API_KEY": apiKey,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(12_000),
        cache: "no-store",
      });

      const durationMs = Date.now() - start;

      if (res.status === 429) {
        await recordUsageLog({
          endpoint: params.endpoint,
          statusCode: 429,
          durationMs,
          researchJobId: params.ctx?.researchJobId,
          errorCode: "CMC_RATE_LIMIT",
        });
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 600 * attempt));
          continue;
        }
        throw new AppError({
          code: "CMC_RATE_LIMIT",
          message: "CoinMarketCap rate limit reached. Please retry shortly.",
          retryable: true,
        });
      }

      if (res.status >= 500) {
        await recordUsageLog({
          endpoint: params.endpoint,
          statusCode: res.status,
          durationMs,
          researchJobId: params.ctx?.researchJobId,
          errorCode: "CMC_UNAVAILABLE",
        });
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 500 * attempt));
          continue;
        }
        throw new AppError({
          code: "CMC_UNAVAILABLE",
          message: "CoinMarketCap market data service is temporarily unavailable.",
          retryable: true,
        });
      }

      const json = await res.json().catch(() => null);
      if (!res.ok) {
        await recordUsageLog({
          endpoint: params.endpoint,
          statusCode: res.status,
          durationMs,
          researchJobId: params.ctx?.researchJobId,
          errorCode: `HTTP_${res.status}`,
        });
        throw new AppError({
          code: "CMC_UNAVAILABLE",
          message: `CoinMarketCap endpoint ${params.endpoint} returned HTTP ${res.status}.`,
          statusCode: res.status === 400 ? 400 : 503,
          retryable: false,
          details: { httpStatus: res.status, endpoint: params.endpoint },
        });
      }

      const validated = params.schema.safeParse(json);
      if (!validated.success) {
        await recordUsageLog({
          endpoint: params.endpoint,
          statusCode: res.status,
          durationMs,
          researchJobId: params.ctx?.researchJobId,
          errorCode: "CMC_SCHEMA_MISMATCH",
        });
        logger.error("CMC response failed Zod validation", {
          endpoint: params.endpoint,
          issues: validated.error.issues.slice(0, 5),
        });
        throw new AppError({
          code: "CMC_UNAVAILABLE",
          message: "Received an unexpected response shape from CoinMarketCap.",
          retryable: false,
        });
      }

      const statusBlock = (validated.data as { status?: { credit_count?: number | null } }).status;
      const credits = statusBlock?.credit_count ?? null;

      void recordUsageLog({
        endpoint: params.endpoint,
        statusCode: res.status,
        durationMs,
        credits,
        researchJobId: params.ctx?.researchJobId,
      });

      return { parsed: validated.data, credits };
    } catch (err) {
      lastError = err;
      if (err instanceof AppError) {
        throw err;
      }
      if (attempt === maxAttempts) {
        throw new AppError({
          code: "CMC_UNAVAILABLE",
          message: "Unable to reach CoinMarketCap market data service.",
          retryable: true,
        });
      }
    }
  }

  throw lastError instanceof AppError
    ? lastError
    : new AppError({
        code: "CMC_UNAVAILABLE",
        message: "CoinMarketCap request failed.",
        retryable: true,
      });
}

export async function fetchCmcAssetMap(
  params?: { symbol?: string; limit?: number },
  ctx?: CmcCallContext
): Promise<CmcResponseWithMeta<AssetIdentity[]>> {
  const retrievedAt = new Date().toISOString();
  const requestParams = {
    symbol: params?.symbol,
    limit: params?.limit ?? 500,
    sort: "cmc_rank",
  };

  if (shouldUseFixtureMode()) {
    let items = getFixtureMap();
    if (params?.symbol) {
      const symSet = new Set(
        params.symbol
          .split(",")
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean)
      );
      items = items.filter((a) => symSet.has(a.symbol));
    }
    return {
      data: items.slice(0, requestParams.limit),
      meta: {
        endpoint: CMC_ENDPOINTS.CRYPTOCURRENCY_MAP,
        requestParams,
        retrievedAt,
        sourceTimestamp: retrievedAt,
        credits: 0,
        cacheHit: false,
        dataMode: "DEMO_FIXTURE",
      },
    };
  }

  const cacheKey = `cmc:map:${requestParams.symbol ?? "all"}:${requestParams.limit}`;
  const { value, cacheHit } = await appCache.getOrSet(
    cacheKey,
    24 * 60 * 60,
    async () => {
      const { parsed, credits } = await rawCmcGet({
        endpoint: CMC_ENDPOINTS.CRYPTOCURRENCY_MAP,
        query: {
          symbol: requestParams.symbol,
          limit: requestParams.limit,
          sort: "cmc_rank",
        },
        schema: cmcMapResponseSchema,
        ctx,
      });
      return {
        items: normaliseCmcMapItems(parsed.data),
        sourceTimestamp: parsed.status.timestamp,
        credits,
      };
    }
  );

  return {
    data: value.items,
    meta: {
      endpoint: CMC_ENDPOINTS.CRYPTOCURRENCY_MAP,
      requestParams,
      retrievedAt,
      sourceTimestamp: value.sourceTimestamp,
      credits: cacheHit ? 0 : value.credits,
      cacheHit,
      dataMode: "LIVE",
    },
  };
}

export async function fetchCmcLatestQuotes(
  cmcIds: number[],
  ctx?: CmcCallContext
): Promise<CmcResponseWithMeta<AssetQuote[]>> {
  const uniqueIds = Array.from(new Set(cmcIds)).filter(
    (id) => Number.isInteger(id) && id > 0
  );
  if (uniqueIds.length === 0) {
    throw new AppError({
      code: "VALIDATION_ERROR",
      message: "At least one valid numeric CMC ID is required.",
    });
  }

  const retrievedAt = new Date().toISOString();
  const idParam = uniqueIds.sort((a, b) => a - b).join(",");
  const requestParams = { id: idParam, convert: "USD" };

  if (shouldUseFixtureMode()) {
    const quotes = getFixtureQuotes(uniqueIds);
    return {
      data: quotes,
      meta: {
        endpoint: CMC_ENDPOINTS.QUOTES_LATEST_V2,
        requestParams,
        retrievedAt,
        sourceTimestamp: quotes[0]?.quoteTimestamp ?? retrievedAt,
        credits: 0,
        cacheHit: false,
        dataMode: "DEMO_FIXTURE",
      },
    };
  }

  const env = getServerEnv();
  const cacheKey = `cmc:quotes:latest:${idParam}`;
  const { value, cacheHit } = await appCache.getOrSet(
    cacheKey,
    env.CACHE_TTL_QUOTES,
    async () => {
      let endpointUsed: CmcEndpoint = CMC_ENDPOINTS.QUOTES_LATEST_V2;
      let parsedData;
      let credits: number | null = null;

      try {
        const res = await rawCmcGet({
          endpoint: CMC_ENDPOINTS.QUOTES_LATEST_V2,
          query: requestParams,
          schema: cmcQuotesLatestResponseSchema,
          ctx,
        });
        parsedData = res.parsed;
        credits = res.credits;
      } catch (err) {
        // Fallback to v3 if v2 is unavailable on the account plan
        if (err instanceof AppError && err.code === "CMC_UNAVAILABLE") {
          endpointUsed = CMC_ENDPOINTS.QUOTES_LATEST_V3;
          const res = await rawCmcGet({
            endpoint: CMC_ENDPOINTS.QUOTES_LATEST_V3,
            query: requestParams,
            schema: cmcQuotesLatestResponseSchema,
            ctx,
          });
          parsedData = res.parsed;
          credits = res.credits;
        } else {
          throw err;
        }
      }

      const quotes: AssetQuote[] = [];
      for (const entry of Object.values(parsedData.data)) {
        const asset = Array.isArray(entry) ? entry[0] : entry;
        if (asset) {
          quotes.push(
            normaliseCmcQuoteAsset(asset, retrievedAt, parsedData.status.timestamp, "LIVE")
          );
        }
      }

      return {
        quotes,
        endpointUsed,
        sourceTimestamp: parsedData.status.timestamp,
        credits,
      };
    }
  );

  return {
    data: value.quotes,
    meta: {
      endpoint: value.endpointUsed,
      requestParams,
      retrievedAt,
      sourceTimestamp: value.sourceTimestamp,
      credits: cacheHit ? 0 : value.credits,
      cacheHit,
      dataMode: "LIVE",
    },
  };
}

export async function fetchCmcHistoricalQuotes(
  params: { cmcId: number; days: number; interval?: "daily" | "hourly" },
  ctx?: CmcCallContext
): Promise<CmcResponseWithMeta<HistoricalQuotePoint[]>> {
  const env = getServerEnv();
  const boundedDays = Math.min(
    Math.max(Math.floor(params.days), 1),
    env.MAX_RESEARCH_PERIOD_DAYS
  );
  const interval = params.interval ?? "daily";
  const retrievedAt = new Date().toISOString();

  const timeEnd = new Date();
  const timeStart = new Date(timeEnd.getTime() - boundedDays * 86_400_000);
  const requestParams = {
    id: params.cmcId,
    time_start: timeStart.toISOString(),
    time_end: timeEnd.toISOString(),
    interval,
    convert: "USD",
  };

  if (shouldUseFixtureMode()) {
    const points = getFixtureHistoricalQuotes(params.cmcId, boundedDays);
    return {
      data: points,
      meta: {
        endpoint: CMC_ENDPOINTS.QUOTES_HISTORICAL_V2,
        requestParams,
        retrievedAt,
        sourceTimestamp: points.at(-1)?.timestamp ?? retrievedAt,
        credits: 0,
        cacheHit: false,
        dataMode: "DEMO_FIXTURE",
      },
    };
  }

  const cacheKey = `cmc:quotes:historical:${params.cmcId}:${boundedDays}:${interval}`;
  const { value, cacheHit } = await appCache.getOrSet(
    cacheKey,
    env.CACHE_TTL_HISTORICAL,
    async () => {
      let endpointUsed: CmcEndpoint = CMC_ENDPOINTS.QUOTES_HISTORICAL_V2;
      let parsedData;
      let credits: number | null = null;

      try {
        const res = await rawCmcGet({
          endpoint: CMC_ENDPOINTS.QUOTES_HISTORICAL_V2,
          query: requestParams,
          schema: cmcQuotesHistoricalResponseSchema,
          ctx,
        });
        parsedData = res.parsed;
        credits = res.credits;
      } catch (err) {
        if (err instanceof AppError && err.code === "CMC_UNAVAILABLE") {
          endpointUsed = CMC_ENDPOINTS.QUOTES_HISTORICAL_V3;
          const res = await rawCmcGet({
            endpoint: CMC_ENDPOINTS.QUOTES_HISTORICAL_V3,
            query: requestParams,
            schema: cmcQuotesHistoricalResponseSchema,
            ctx,
          });
          parsedData = res.parsed;
          credits = res.credits;
        } else {
          throw err;
        }
      }

      const rawData = parsedData.data;
      const rawAsset =
        "quotes" in rawData && Array.isArray(rawData.quotes)
          ? rawData
          : (rawData as Record<string, { quotes: Parameters<typeof normaliseCmcHistoricalPoints>[1] }>)[
              String(params.cmcId)
            ] ??
            Object.values(
              rawData as Record<
                string,
                { quotes: Parameters<typeof normaliseCmcHistoricalPoints>[1] }
              >
            )[0];

      const points =
        rawAsset && Array.isArray(rawAsset.quotes)
          ? normaliseCmcHistoricalPoints(
              params.cmcId,
              rawAsset.quotes,
              retrievedAt,
              "LIVE"
            )
          : [];

      return {
        points,
        endpointUsed,
        sourceTimestamp: parsedData.status.timestamp,
        credits,
      };
    }
  );

  return {
    data: value.points,
    meta: {
      endpoint: value.endpointUsed,
      requestParams,
      retrievedAt,
      sourceTimestamp: value.sourceTimestamp,
      credits: cacheHit ? 0 : value.credits,
      cacheHit,
      dataMode: "LIVE",
    },
  };
}

export async function fetchCmcGlobalMetrics(
  ctx?: CmcCallContext
): Promise<CmcResponseWithMeta<GlobalMarketSnapshot>> {
  const retrievedAt = new Date().toISOString();
  const requestParams = { convert: "USD" };

  if (shouldUseFixtureMode()) {
    const snap = getFixtureGlobalMetrics();
    return {
      data: snap,
      meta: {
        endpoint: CMC_ENDPOINTS.GLOBAL_METRICS_LATEST,
        requestParams,
        retrievedAt,
        sourceTimestamp: snap.quoteTimestamp,
        credits: 0,
        cacheHit: false,
        dataMode: "DEMO_FIXTURE",
      },
    };
  }

  const cacheKey = "cmc:global-metrics:latest";
  const { value, cacheHit } = await appCache.getOrSet(cacheKey, 90, async () => {
    const { parsed, credits } = await rawCmcGet({
      endpoint: CMC_ENDPOINTS.GLOBAL_METRICS_LATEST,
      query: requestParams,
      schema: cmcGlobalMetricsResponseSchema,
      ctx,
    });
    return {
      snapshot: normaliseCmcGlobalMetrics(parsed, retrievedAt, "LIVE"),
      sourceTimestamp: parsed.status.timestamp,
      credits,
    };
  });

  return {
    data: value.snapshot,
    meta: {
      endpoint: CMC_ENDPOINTS.GLOBAL_METRICS_LATEST,
      requestParams,
      retrievedAt,
      sourceTimestamp: value.sourceTimestamp,
      credits: cacheHit ? 0 : value.credits,
      cacheHit,
      dataMode: "LIVE",
    },
  };
}

export async function fetchCmcMarketListings(
  params?: { start?: number; limit?: number },
  ctx?: CmcCallContext
): Promise<CmcResponseWithMeta<AssetQuote[]>> {
  const start = Math.max(1, params?.start ?? 1);
  const limit = Math.min(Math.max(1, params?.limit ?? 20), 100);
  const retrievedAt = new Date().toISOString();
  const requestParams = { start, limit, convert: "USD" };

  if (shouldUseFixtureMode()) {
    const quotes = getFixtureQuotes().slice(start - 1, start - 1 + limit);
    return {
      data: quotes,
      meta: {
        endpoint: CMC_ENDPOINTS.LISTINGS_LATEST,
        requestParams,
        retrievedAt,
        sourceTimestamp: quotes[0]?.quoteTimestamp ?? retrievedAt,
        credits: 0,
        cacheHit: false,
        dataMode: "DEMO_FIXTURE",
      },
    };
  }

  const cacheKey = `cmc:listings:${start}:${limit}`;
  const { value, cacheHit } = await appCache.getOrSet(cacheKey, 300, async () => {
    const { parsed, credits } = await rawCmcGet({
      endpoint: CMC_ENDPOINTS.LISTINGS_LATEST,
      query: requestParams,
      schema: cmcListingsLatestResponseSchema,
      ctx,
    });
    const quotes = parsed.data.map((a) =>
      normaliseCmcQuoteAsset(a, retrievedAt, parsed.status.timestamp, "LIVE")
    );
    return {
      quotes,
      sourceTimestamp: parsed.status.timestamp,
      credits,
    };
  });

  return {
    data: value.quotes,
    meta: {
      endpoint: CMC_ENDPOINTS.LISTINGS_LATEST,
      requestParams,
      retrievedAt,
      sourceTimestamp: value.sourceTimestamp,
      credits: cacheHit ? 0 : value.credits,
      cacheHit,
      dataMode: "LIVE",
    },
  };
}

// ── New CoinMarketCap Pro Endpoints (1 to 5) ─────────────────────────────────

const cmcFlexibleStatusSchema = z.object({
  timestamp: z.string().optional(),
  error_code: z.union([z.number(), z.string()]).optional(),
  error_message: z.string().nullable().optional(),
  credit_count: z.number().nullable().optional(),
});

const cmcOhlcvHistoricalSchema = z.object({
  status: cmcFlexibleStatusSchema,
  data: z.object({
    id: z.number(),
    name: z.string(),
    symbol: z.string(),
    quotes: z.array(
      z.object({
        time_open: z.string().optional(),
        time_close: z.string().optional(),
        quote: z.object({
          USD: z.object({
            open: z.number().nullable().optional(),
            high: z.number().nullable().optional(),
            low: z.number().nullable().optional(),
            close: z.number().nullable().optional(),
            volume: z.number().nullable().optional(),
            market_cap: z.number().nullable().optional(),
            timestamp: z.string(),
          }),
        }),
      })
    ),
  }),
});

export async function fetchCmcOhlcvHistorical(
  params: { cmcId: number; days: number },
  ctx?: CmcCallContext
): Promise<CmcResponseWithMeta<HistoricalQuotePoint[]>> {
  const days = Math.min(Math.max(2, Math.floor(params.days)), 365);
  const retrievedAt = new Date().toISOString();
  const requestParams = { id: params.cmcId, count: days, convert: "USD" };

  if (shouldUseFixtureMode()) {
    const pts = getFixtureHistoricalQuotes(params.cmcId, days).map((p, idx, arr) => {
      const close = Number(p.priceUsd ?? 0);
      const open = idx > 0 ? Number(arr[idx - 1]?.priceUsd ?? close) : close;
      const high = Math.max(open, close) * 1.012;
      const low = Math.min(open, close) * 0.988;
      return {
        ...p,
        openUsd: open.toFixed(6),
        highUsd: high.toFixed(6),
        lowUsd: low.toFixed(6),
        closeUsd: close.toFixed(6),
      };
    });
    return {
      data: pts,
      meta: {
        endpoint: CMC_ENDPOINTS.OHLCV_HISTORICAL_V2,
        requestParams,
        retrievedAt,
        sourceTimestamp: pts[pts.length - 1]?.timestamp ?? retrievedAt,
        credits: 0,
        cacheHit: false,
        dataMode: "DEMO_FIXTURE",
      },
    };
  }

  const cacheKey = `cmc:ohlcv:v2:${params.cmcId}:${days}`;
  const { value, cacheHit } = await appCache.getOrSet(cacheKey, 600, async () => {
    const { parsed, credits } = await rawCmcGet({
      endpoint: CMC_ENDPOINTS.OHLCV_HISTORICAL_V2,
      query: requestParams,
      schema: cmcOhlcvHistoricalSchema,
      ctx,
    });

    const points: HistoricalQuotePoint[] = parsed.data.quotes.map((q) => {
      const usd = q.quote.USD;
      const closeVal = usd.close ?? usd.open ?? null;
      return {
        cmcId: parsed.data.id,
        timestamp: usd.timestamp,
        priceUsd: closeVal !== null ? String(closeVal) : null,
        openUsd: usd.open != null ? String(usd.open) : null,
        highUsd: usd.high != null ? String(usd.high) : null,
        lowUsd: usd.low != null ? String(usd.low) : null,
        closeUsd: usd.close != null ? String(usd.close) : null,
        volume24hUsd: usd.volume != null ? String(usd.volume) : null,
        marketCapUsd: usd.market_cap != null ? String(usd.market_cap) : null,
        retrievedAt,
        source: "coinmarketcap",
        dataMode: "LIVE",
      };
    });

    return {
      points,
      sourceTimestamp: parsed.status.timestamp ?? retrievedAt,
      credits,
    };
  });

  return {
    data: value.points,
    meta: {
      endpoint: CMC_ENDPOINTS.OHLCV_HISTORICAL_V2,
      requestParams,
      retrievedAt,
      sourceTimestamp: value.sourceTimestamp,
      credits: cacheHit ? 0 : value.credits,
      cacheHit,
      dataMode: "LIVE",
    },
  };
}

const cmcFearAndGreedLatestSchema = z.object({
  status: cmcFlexibleStatusSchema,
  data: z.object({
    value: z.number(),
    update_time: z.string(),
    value_classification: z.string(),
  }),
});

const cmcFearAndGreedHistoricalSchema = z.object({
  status: cmcFlexibleStatusSchema,
  data: z.array(
    z.object({
      timestamp: z.union([z.string(), z.number()]),
      value: z.number(),
      value_classification: z.string(),
    })
  ),
});

export async function fetchCmcFearAndGreed(
  ctx?: CmcCallContext
): Promise<CmcResponseWithMeta<FearAndGreedSnapshot>> {
  const retrievedAt = new Date().toISOString();

  if (shouldUseFixtureMode()) {
    const now = Date.now();
    const demoHistory = [42, 46, 51, 48, 53, 55, 58].map((v, i) => ({
      timestamp: new Date(now - (6 - i) * 86_400_000).toISOString(),
      value: v,
      classification: v >= 55 ? "Greed" : v <= 44 ? "Fear" : "Neutral",
    }));
    const latest = demoHistory[demoHistory.length - 1]!;
    return {
      data: {
        value: latest.value,
        classification: latest.classification,
        updatedAt: retrievedAt,
        history: demoHistory,
        dataMode: "DEMO_FIXTURE",
      },
      meta: {
        endpoint: CMC_ENDPOINTS.FEAR_AND_GREED_LATEST,
        requestParams: { limit: 14 },
        retrievedAt,
        sourceTimestamp: retrievedAt,
        credits: 0,
        cacheHit: false,
        dataMode: "DEMO_FIXTURE",
      },
    };
  }

  const cacheKey = "cmc:fear-and-greed:v3:14";
  const { value, cacheHit } = await appCache.getOrSet(cacheKey, 900, async () => {
    const [latestRes, histRes] = await Promise.all([
      rawCmcGet({
        endpoint: CMC_ENDPOINTS.FEAR_AND_GREED_LATEST,
        query: {},
        schema: cmcFearAndGreedLatestSchema,
        ctx,
      }),
      rawCmcGet({
        endpoint: CMC_ENDPOINTS.FEAR_AND_GREED_HISTORICAL,
        query: { limit: 14 },
        schema: cmcFearAndGreedHistoricalSchema,
        ctx,
      }),
    ]);

    const history = histRes.parsed.data
      .map((item) => {
        const tsNum = Number(item.timestamp);
        const iso = Number.isFinite(tsNum)
          ? new Date(tsNum * 1000).toISOString()
          : String(item.timestamp);
        return {
          timestamp: iso,
          value: item.value,
          classification: item.value_classification,
        };
      })
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));

    const snapshot: FearAndGreedSnapshot = {
      value: latestRes.parsed.data.value,
      classification: latestRes.parsed.data.value_classification,
      updatedAt: latestRes.parsed.data.update_time,
      history,
      dataMode: "LIVE",
    };

    return {
      snapshot,
      sourceTimestamp: latestRes.parsed.data.update_time,
      credits: (latestRes.credits ?? 0) + (histRes.credits ?? 0),
    };
  });

  return {
    data: value.snapshot,
    meta: {
      endpoint: CMC_ENDPOINTS.FEAR_AND_GREED_LATEST,
      requestParams: { limit: 14 },
      retrievedAt,
      sourceTimestamp: value.sourceTimestamp,
      credits: cacheHit ? 0 : value.credits,
      cacheHit,
      dataMode: "LIVE",
    },
  };
}

const cmcAssetInfoItemSchema = z.object({
  id: z.number(),
  name: z.string(),
  symbol: z.string(),
  slug: z.string(),
  category: z.string().optional().default("coin"),
  description: z.string().nullable().optional(),
  logo: z.string().nullable().optional(),
  notice: z.string().nullable().optional(),
  tags: z.array(z.string()).nullable().optional(),
  date_launched: z.string().nullable().optional(),
  urls: z
    .object({
      website: z.array(z.string()).optional(),
      twitter: z.array(z.string()).optional(),
      technical_doc: z.array(z.string()).optional(),
      source_code: z.array(z.string()).optional(),
      explorer: z.array(z.string()).optional(),
      reddit: z.array(z.string()).optional(),
    })
    .optional(),
  contract_address: z
    .array(
      z.object({
        contract_address: z.string(),
        platform: z
          .object({
            name: z.string().optional(),
            coin: z.object({ symbol: z.string().optional() }).optional(),
          })
          .optional(),
      })
    )
    .nullable()
    .optional(),
});

const cmcAssetInfoResponseSchema = z.object({
  status: cmcFlexibleStatusSchema,
  data: z.record(z.string(), cmcAssetInfoItemSchema),
});

export async function fetchCmcAssetInfo(
  cmcId: number,
  ctx?: CmcCallContext
): Promise<CmcResponseWithMeta<AssetProfileInfo | null>> {
  const retrievedAt = new Date().toISOString();
  const requestParams = { id: cmcId };

  if (shouldUseFixtureMode()) {
    const quote = getFixtureQuotes().find((q) => q.cmcId === cmcId);
    const fallback: AssetProfileInfo | null = quote
      ? {
          cmcId: quote.cmcId,
          name: quote.name,
          symbol: quote.symbol,
          slug: quote.slug ?? quote.symbol.toLowerCase(),
          category: "coin",
          description: `${quote.name} (${quote.symbol}) is a digital asset tracked on CoinMarketCap.`,
          logo: `https://s2.coinmarketcap.com/static/img/coins/64x64/${quote.cmcId}.png`,
          notice: null,
          tags: quote.tags ?? [],
          dateLaunched: null,
          urls: {
            website: [],
            twitter: [],
            technicalDoc: [],
            sourceCode: [],
            explorer: [],
            reddit: [],
          },
          contracts: [],
          dataMode: "DEMO_FIXTURE",
        }
      : null;

    return {
      data: fallback,
      meta: {
        endpoint: CMC_ENDPOINTS.CRYPTOCURRENCY_INFO_V2,
        requestParams,
        retrievedAt,
        sourceTimestamp: retrievedAt,
        credits: 0,
        cacheHit: false,
        dataMode: "DEMO_FIXTURE",
      },
    };
  }

  const cacheKey = `cmc:info:v2:${cmcId}`;
  const { value, cacheHit } = await appCache.getOrSet(cacheKey, 21_600, async () => {
    const { parsed, credits } = await rawCmcGet({
      endpoint: CMC_ENDPOINTS.CRYPTOCURRENCY_INFO_V2,
      query: requestParams,
      schema: cmcAssetInfoResponseSchema,
      ctx,
    });
    const item = parsed.data[String(cmcId)] ?? Object.values(parsed.data)[0];
    if (!item) {
      return {
        info: null,
        sourceTimestamp: parsed.status.timestamp ?? retrievedAt,
        credits,
      };
    }

    const contracts: AssetContractInfo[] = (item.contract_address ?? []).map(
      (c) => ({
        address: c.contract_address,
        platform: c.platform?.name ?? "Blockchain",
        coinSymbol: c.platform?.coin?.symbol,
      })
    );

    const info: AssetProfileInfo = {
      cmcId: item.id,
      name: item.name,
      symbol: item.symbol,
      slug: item.slug,
      category: item.category ?? "coin",
      description: item.description?.trim() ?? "",
      logo: item.logo ?? null,
      notice: item.notice?.trim() || null,
      tags: (item.tags ?? []).slice(0, 12),
      dateLaunched: item.date_launched ?? null,
      urls: {
        website: item.urls?.website ?? [],
        twitter: item.urls?.twitter ?? [],
        technicalDoc: item.urls?.technical_doc ?? [],
        sourceCode: item.urls?.source_code ?? [],
        explorer: item.urls?.explorer ?? [],
        reddit: item.urls?.reddit ?? [],
      },
      contracts,
      dataMode: "LIVE",
    };

    return {
      info,
      sourceTimestamp: parsed.status.timestamp ?? retrievedAt,
      credits,
    };
  });

  return {
    data: value.info,
    meta: {
      endpoint: CMC_ENDPOINTS.CRYPTOCURRENCY_INFO_V2,
      requestParams,
      retrievedAt,
      sourceTimestamp: value.sourceTimestamp,
      credits: cacheHit ? 0 : value.credits,
      cacheHit,
      dataMode: "LIVE",
    },
  };
}

const cmcCategoryItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  title: z.string().optional(),
  description: z.string().nullable().optional(),
  num_tokens: z.number().nullable().optional(),
  avg_price_change: z.number().nullable().optional(),
  market_cap: z.number().nullable().optional(),
  market_cap_change: z.number().nullable().optional(),
  volume: z.number().nullable().optional(),
  volume_change: z.number().nullable().optional(),
});

const cmcCategoriesResponseSchema = z.object({
  status: cmcFlexibleStatusSchema,
  data: z.array(cmcCategoryItemSchema),
});

export async function fetchCmcCategories(
  limit = 40,
  ctx?: CmcCallContext
): Promise<CmcResponseWithMeta<CmcCategoryItem[]>> {
  const safeLimit = Math.min(Math.max(5, limit), 100);
  const retrievedAt = new Date().toISOString();
  const requestParams = { limit: safeLimit };

  if (shouldUseFixtureMode()) {
    const demo: CmcCategoryItem[] = [
      {
        id: "demo-ai",
        name: "AI & Big Data",
        title: "AI & Big Data",
        description: "Decentralized AI compute and data networks.",
        numTokens: 85,
        marketCapUsd: 28_500_000_000,
        marketCapChange24h: 4.8,
        volume24hUsd: 2_900_000_000,
        volumeChange24h: 19.2,
        avgPriceChange24h: 5.1,
      },
      {
        id: "demo-defi",
        name: "DeFi",
        title: "DeFi",
        description: "Decentralized exchanges, lending, and staking protocols.",
        numTokens: 210,
        marketCapUsd: 92_000_000_000,
        marketCapChange24h: 2.6,
        volume24hUsd: 6_100_000_000,
        volumeChange24h: 11.4,
        avgPriceChange24h: 3.2,
      },
    ];
    return {
      data: demo,
      meta: {
        endpoint: CMC_ENDPOINTS.CRYPTOCURRENCY_CATEGORIES,
        requestParams,
        retrievedAt,
        sourceTimestamp: retrievedAt,
        credits: 0,
        cacheHit: false,
        dataMode: "DEMO_FIXTURE",
      },
    };
  }

  const cacheKey = `cmc:categories:v1:${safeLimit}`;
  const { value, cacheHit } = await appCache.getOrSet(cacheKey, 600, async () => {
    const { parsed, credits } = await rawCmcGet({
      endpoint: CMC_ENDPOINTS.CRYPTOCURRENCY_CATEGORIES,
      query: requestParams,
      schema: cmcCategoriesResponseSchema,
      ctx,
    });

    const items: CmcCategoryItem[] = parsed.data
      .filter(
        (c) =>
          (c.market_cap ?? 0) >= 50_000_000 &&
          (c.num_tokens ?? 0) >= 5 &&
          (c.volume ?? 0) > 0
      )
      .map((c) => ({
        id: c.id,
        name: c.name,
        title: c.title ?? c.name,
        description: c.description?.trim() ?? "",
        numTokens: c.num_tokens ?? 0,
        marketCapUsd: c.market_cap ?? 0,
        marketCapChange24h: c.market_cap_change ?? 0,
        volume24hUsd: c.volume ?? 0,
        volumeChange24h: c.volume_change ?? 0,
        avgPriceChange24h: c.avg_price_change ?? 0,
      }))
      .sort((a, b) => b.marketCapChange24h - a.marketCapChange24h);

    return {
      items,
      sourceTimestamp: parsed.status.timestamp ?? retrievedAt,
      credits,
    };
  });

  return {
    data: value.items,
    meta: {
      endpoint: CMC_ENDPOINTS.CRYPTOCURRENCY_CATEGORIES,
      requestParams,
      retrievedAt,
      sourceTimestamp: value.sourceTimestamp,
      credits: cacheHit ? 0 : value.credits,
      cacheHit,
      dataMode: "LIVE",
    },
  };
}

export async function fetchCmcTrendingRadar(
  limit = 10,
  ctx?: CmcCallContext
): Promise<CmcResponseWithMeta<TrendingRadarPayload>> {
  const safeLimit = Math.min(Math.max(3, limit), 20);
  const retrievedAt = new Date().toISOString();
  const requestParams = { limit: safeLimit, convert: "USD" };

  if (shouldUseFixtureMode()) {
    const quotes = getFixtureQuotes().slice(0, safeLimit);
    return {
      data: {
        mostVisited: quotes.slice(0, 6),
        trendingLatest: quotes.slice(0, 6).reverse(),
        dataMode: "DEMO_FIXTURE",
        retrievedAt,
      },
      meta: {
        endpoint: CMC_ENDPOINTS.TRENDING_MOST_VISITED,
        requestParams,
        retrievedAt,
        sourceTimestamp: retrievedAt,
        credits: 0,
        cacheHit: false,
        dataMode: "DEMO_FIXTURE",
      },
    };
  }

  const cacheKey = `cmc:trending-radar:v1:${safeLimit}`;
  const { value, cacheHit } = await appCache.getOrSet(cacheKey, 300, async () => {
    const [visitedRes, trendingRes] = await Promise.all([
      rawCmcGet({
        endpoint: CMC_ENDPOINTS.TRENDING_MOST_VISITED,
        query: requestParams,
        schema: cmcListingsLatestResponseSchema,
        ctx,
      }),
      rawCmcGet({
        endpoint: CMC_ENDPOINTS.TRENDING_LATEST,
        query: requestParams,
        schema: cmcListingsLatestResponseSchema,
        ctx,
      }),
    ]);

    const mostVisited = visitedRes.parsed.data.map((a) =>
      normaliseCmcQuoteAsset(
        a,
        retrievedAt,
        visitedRes.parsed.status.timestamp,
        "LIVE"
      )
    );
    const trendingLatest = trendingRes.parsed.data.map((a) =>
      normaliseCmcQuoteAsset(
        a,
        retrievedAt,
        trendingRes.parsed.status.timestamp,
        "LIVE"
      )
    );

    return {
      payload: {
        mostVisited,
        trendingLatest,
        dataMode: "LIVE" as DataMode,
        retrievedAt,
      },
      sourceTimestamp: visitedRes.parsed.status.timestamp,
      credits: (visitedRes.credits ?? 0) + (trendingRes.credits ?? 0),
    };
  });

  return {
    data: value.payload,
    meta: {
      endpoint: CMC_ENDPOINTS.TRENDING_MOST_VISITED,
      requestParams,
      retrievedAt,
      sourceTimestamp: value.sourceTimestamp,
      credits: cacheHit ? 0 : value.credits,
      cacheHit,
      dataMode: "LIVE",
    },
  };
}
