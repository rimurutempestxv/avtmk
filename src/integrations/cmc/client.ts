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
  AssetIdentity,
  AssetQuote,
  DataMode,
  GlobalMarketSnapshot,
  HistoricalQuotePoint,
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

      await recordUsageLog({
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
