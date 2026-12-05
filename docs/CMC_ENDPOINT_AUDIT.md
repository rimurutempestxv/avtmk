# CoinMarketCap Endpoint Audit — Verity Markets (AVT)

Run `npm run phase0:probe` with a live `CMC_API_KEY` in `.env` and record the actual HTTP status, plan entitlement, response shape, and credit cost below before building Phase 1–2 integrations.

| Purpose | Candidate Endpoint | HTTP Status | Entitled? | Credits | Notes / Timestamps |
|---|---|---:|:---:|---:|---|
| Asset identity | `/v1/cryptocurrency/map` | _pending_ | _pending_ | _pending_ | Resolve ticker/slug/name to stable `cmcId` |
| Latest quotes (v3) | `/v3/cryptocurrency/quotes/latest` | _pending_ | _pending_ | _pending_ | Test against v2 fallback if unavailable |
| Latest quotes (v2) | `/v2/cryptocurrency/quotes/latest` | _pending_ | _pending_ | _pending_ | Standard Pro API v2 quotes endpoint |
| Historical quotes (v3) | `/v3/cryptocurrency/quotes/historical` | _pending_ | _pending_ | _pending_ | Check Startup-tier entitlement & interval options |
| Historical quotes (v2) | `/v2/cryptocurrency/quotes/historical` | _pending_ | _pending_ | _pending_ | Check Startup-tier entitlement & interval options |
| Global market | `/v1/global-metrics/quotes/latest` | _pending_ | _pending_ | _pending_ | Global market cap, 24h volume, BTC/ETH dominance |
| Market listings | `/v1/cryptocurrency/listings/latest` | _pending_ | _pending_ | _pending_ | Bounded listings sample (`limit`) |
| Historical OHLCV (v5) | `/v5/cryptocurrency/ohlcv/historical` | _pending_ | _pending_ | _pending_ | Optional candlestick history if entitled |
| Historical OHLCV (v2) | `/v2/cryptocurrency/ohlcv/historical` | _pending_ | _pending_ | _pending_ | Optional fallback if v5 is unavailable |
