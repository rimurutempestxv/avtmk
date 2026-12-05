# Phase 0 API Access Report — Verity Markets (AVT)

**Last Verified:** 2026-12-05T02:47:14Z  
**Status:** CoinMarketCap Pro API verified live (`HTTP 200 OK` across all core MVP endpoints)

## Checklist (Phase 0 Gate)
- [x] CoinMarketCap hackathon API key verified live (Startup-tier historical + global + listings + map access confirmed)
- [x] Live CMC asset map call succeeded (`/v1/cryptocurrency/map`, HTTP 200, 0 credits)
- [x] Live CMC current quote call succeeded (`/v2/cryptocurrency/quotes/latest`, HTTP 200, 1 credit)
- [x] Live CMC historical quote call succeeded (`/v2/cryptocurrency/quotes/historical`, HTTP 200, 1 credit)
- [x] Live CMC global metrics call succeeded (`/v1/global-metrics/quotes/latest`, HTTP 200, 1 credit)
- [x] Live CMC listings call succeeded (`/v1/cryptocurrency/listings/latest`, HTTP 200, 1 credit)
- [x] Live Gemini Interactions API key (`GEMINI_API_KEY`) verified with tool calling + structured JSON synthesis (`gemini-3.5-flash-lite`, 7 tool calls, `COMPLETED`)
- [ ] Telegram bot token (`TELEGRAM_BOT_TOKEN`) configured (optional until webhook setup)
- [x] Managed PostgreSQL (`DATABASE_URL` via Neon Postgres `avtmk-db` on Vercel) connected and synced via `prisma db push`

## Sanitized Evidence Log (`npm run phase0:probe`)

| Service | Target | HTTP | OK | Latency (ms) | Credits | Summary |
|---|---|---:|:---:|---:|---:|---|
| CoinMarketCap | `/v1/cryptocurrency/map?symbol=BTC,ETH&limit=5` | 200 | YES | 1475 | 0 | OK · data=array(len=20) · ts=2026-12-05T02:47:16.185Z |
| CoinMarketCap | `/v2/cryptocurrency/quotes/latest?id=1,1027` | 200 | YES | 876 | 1 | OK · data=keys(1,1027) · ts=2026-12-05T02:47:16.966Z |
| CoinMarketCap | `/v2/cryptocurrency/quotes/historical?id=1&count=5&interval=daily` | 200 | YES | 274 | 1 | OK · data=keys(id,name,symbol,is_active,is_fiat,quotes) · ts=2026-12-05T02:47:18.430Z |
| CoinMarketCap | `/v3/cryptocurrency/quotes/historical?id=1&count=5&interval=daily` | 200 | YES | 278 | 1 | OK · data=keys(1) · ts=2026-12-05T02:47:18.709Z |
| CoinMarketCap | `/v1/global-metrics/quotes/latest` | 200 | YES | 830 | 1 | OK · data=keys(quote,btc_dominance,eth_dominance,active_cryptocurrencies,...) · ts=2026-12-05T02:47:19.544Z |
| CoinMarketCap | `/v1/cryptocurrency/listings/latest?limit=5` | 200 | YES | 755 | 1 | OK · data=array(len=5) · ts=2026-12-05T02:47:20.303Z |
| CoinMarketCap | `/v2/cryptocurrency/ohlcv/historical?id=1&count=5` | 200 | YES | 277 | 1 | OK · data=keys(id,name,symbol,quotes) · ts=2026-12-05T02:47:20.585Z |
