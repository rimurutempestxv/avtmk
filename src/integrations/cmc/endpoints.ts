/**
 * Explicit allowlist of CoinMarketCap Pro API endpoints.
 * Only endpoints verified in Phase 0 (docs/CMC_ENDPOINT_AUDIT.md) should be used
 * in production workflows.
 */
export const CMC_ENDPOINTS = {
  CRYPTOCURRENCY_MAP: "/v1/cryptocurrency/map",
  QUOTES_LATEST_V2: "/v2/cryptocurrency/quotes/latest",
  QUOTES_LATEST_V3: "/v3/cryptocurrency/quotes/latest",
  QUOTES_HISTORICAL_V2: "/v2/cryptocurrency/quotes/historical",
  QUOTES_HISTORICAL_V3: "/v3/cryptocurrency/quotes/historical",
  GLOBAL_METRICS_LATEST: "/v1/global-metrics/quotes/latest",
  LISTINGS_LATEST: "/v1/cryptocurrency/listings/latest",
  OHLCV_HISTORICAL_V2: "/v2/cryptocurrency/ohlcv/historical",
  OHLCV_HISTORICAL_V5: "/v5/cryptocurrency/ohlcv/historical",
} as const;

export type CmcEndpoint = (typeof CMC_ENDPOINTS)[keyof typeof CMC_ENDPOINTS];

export const CMC_ALLOWED_ENDPOINT_SET = new Set<string>(
  Object.values(CMC_ENDPOINTS)
);
