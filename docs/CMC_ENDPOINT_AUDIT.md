# CoinMarketCap Endpoint Audit — Verity Markets (AVT)

**Audit Timestamp:** 2026-12-05T02:47:14Z  
**Method:** `npm run phase0:probe` against live CoinMarketCap Pro API (`https://pro-api.coinmarketcap.com`, server-side `X-CMC_PRO_API_KEY` header)

| Purpose | Candidate Endpoint | HTTP Status | Entitled? | Credits | Notes / Observed Response Shape |
|---|---|---:|:---:|---:|---|
| Asset identity | `/v1/cryptocurrency/map` | 200 | YES | 0 | `data` array of canonical assets with `id`, `name`, `symbol`, `slug`, `rank` |
| Latest quotes (v2) | `/v2/cryptocurrency/quotes/latest` | 200 | YES | 1 | **Primary latest quote endpoint.** `data` keyed by CMC ID (`1`, `1027`) with USD quote & timestamps |
| Latest quotes (v3) | `/v3/cryptocurrency/quotes/latest` | 200 | YES (note) | 1 | Returns HTTP 200 (`error_code: "0"` string); v2 selected as primary for stable ID-keyed shape |
| Historical quotes (v2) | `/v2/cryptocurrency/quotes/historical` | 200 | YES | 1 | **Primary historical series endpoint.** Returns `id`, `name`, `symbol`, `quotes[]` with UTC timestamps |
| Historical quotes (v3) | `/v3/cryptocurrency/quotes/historical` | 200 | YES | 1 | Available as fallback; returns `data` keyed by CMC ID |
| Global market | `/v1/global-metrics/quotes/latest` | 200 | YES | 1 | **Primary global overview endpoint.** Returns `btc_dominance`, `eth_dominance`, `active_cryptocurrencies`, `quote.USD` |
| Market listings | `/v1/cryptocurrency/listings/latest` | 200 | YES | 1 | **Primary market listings endpoint.** Returns ranked asset array with USD quotes |
| Historical OHLCV (v2) | `/v2/cryptocurrency/ohlcv/historical` | 200 | YES | 1 | Entitled and verified for candlestick history |
| Historical OHLCV (v5) | `/v5/cryptocurrency/ohlcv/historical` | 400 | NO (param diff) | 0 | Returned CMC error 4002 (`Missing required parameter.`); excluded in favor of verified `/v2/cryptocurrency/quotes/historical` |
