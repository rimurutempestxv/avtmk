# System Architecture: AVT (Ask · Verify · Trust) & VERA

## 1. Modular Monolith Overview

AVT runs as a single Next.js App Router + TypeScript application deployed on Vercel and backed by managed Neon PostgreSQL via Prisma ORM. Domain modules live in `src/modules/` and external provider clients stay strictly isolated in `src/integrations/`.

```text
Web Browser (Desktop / Mobile)          Telegram Bot Webhook
        |                                        |
        +-------------------+--------------------+
                            v
   Next.js App Router API Layer (Zod validation, rate limiting, cookies)
                            |
                            v
   Domain Services (src/modules/*)
   - auth/       EIP-4361 SIWE, EIP-55 checksum, Solana SIWS, HMAC sessions
   - assets/     CMC ID resolver & 5-check deterministic Coin Risk X-Ray
   - market/     Normalised live quotes, OHLCV, Fear & Greed, Categories, Trending
   - analytics/  Pure decimal.js math (returns, drawdown, volatility, spreads)
   - evidence/   EvidenceRecord creation & claim validation
   - research/   Orchestrator, job lifecycle, per-wallet scoped report store
   - vera/       Autonomous 8-sector intelligence engine, Voice TTS & Autopilot
   - alerts/     Per-owner Watchlist & USD price threshold evaluation
                            |
        +-------------------+--------------------+
        v                                        v
Neon PostgreSQL (Prisma ORM)       Server-Only Integrations (src/integrations/*)
- User, AuthNonce, GuestUsage      - cmc/      CoinMarketCap Pro API client
- ResearchJob, Finding             - gemini/   Google Gen AI SDK (tools + TTS)
- EvidenceRecord, Calculation      - telegram/ Bot webhook adapter
- Watchlist, WatchlistItem, Alert
```

---

## 2. Core Engineering Invariants

1. **Zero Client Secret Leakage:** Only server-side files in `src/integrations/` read `CMC_API_KEY`, `GEMINI_API_KEY`, `DATABASE_URL`, `AUTH_SECRET`, and `TELEGRAM_BOT_TOKEN`.
2. **Deterministic Math:** All financial arithmetic lives in `src/modules/analytics/` using `decimal.js` with zero external I/O. Gemini never fabricates live numbers.
3. **Strict Per-Wallet Data Isolation:**
   - Authenticated requests carry an HttpOnly HMAC-signed `avt_session` cookie bound to `userId`, `walletAddress`, and `walletChain`.
   - `GET /api/research`, `GET /api/research/[id]`, `GET /api/research/[id]/evidence`, `/api/watchlists`, and `/api/alerts` strictly scope records by `session.userId`.
   - Unauthenticated guests are strictly isolated via HttpOnly `avt_guest` and `avt_guest_reports` cookies and never see any connected wallet's reports or another guest's data.
   - Client-side Trader chart drawings and profile preferences are namespaced in `localStorage` by wallet address.
4. **Standardized Off-Chain Wallet Sign-In:**
   - EVM login issues EIP-4361 (SIWE) challenges matching the live request domain, URI, active `chainId`, EIP-55 checksummed address, single-use nonce, and 10-minute expiration.
   - Solana login uses native Solana Wallet Standard SIWS (`provider.signIn`) with Ed25519 verification against the exact signed message and nonce.
5. **Transaction-Safe Persistence & Idempotency:** Research jobs, findings, calculations, and evidence records are written transactionally with owner-scoped idempotency keys.

---

## 3. API Route Map

| Route | Method(s) | Purpose |
| --- | --- | --- |
| `/api/health` | `GET` | Service readiness and configured integrations check |
| `/api/auth/nonce` | `POST` | Issue single-use EIP-4361 (SIWE) or SIWS sign-in challenge |
| `/api/auth/verify` | `POST` | Verify EVM secp256k1 or Solana Ed25519 signature and set HttpOnly session |
| `/api/auth/session` | `GET` | Return current wallet profile summary or guest trial quota |
| `/api/auth/logout` | `POST` | Clear `avt_session` cookie |
| `/api/market/overview` | `GET` | Global metrics, Top 20 listings, gainers/decliners, Fear & Greed index |
| `/api/market/listings` | `GET` | Bounded live CMC market listings |
| `/api/assets/search` | `GET` | Fast symbol/name/CMC ID search |
| `/api/assets/[cmcId]` | `GET` | Live coin quote, official CMC info, contracts, and 5-Check Risk X-Ray |
| `/api/assets/[cmcId]/history` | `GET` | Historical quotes + genuine CMC OHLCV candlesticks (`7D` to `1Y`) |
| `/api/compare` | `GET`, `POST` | Aligned multi-coin comparison (2 to 5 coins, normalized returns) |
| `/api/research` | `GET`, `POST` | List owner-scoped reports / run new evidence-backed research job |
| `/api/research/[id]` | `GET` | Owner-scoped single report lookup |
| `/api/research/[id]/evidence` | `GET` | Owner-scoped evidence & calculation audit payload |
| `/api/vera/intelligence` | `GET` | 8-sector scores, market regime, signals, CMC Categories, Attention Radar |
| `/api/vera/talk` | `POST` | Screen-aware conversational VERA engine + Autopilot action execution + TTS |
| `/api/vera/speak` | `POST` | On-demand Gemini TTS synthesis for any report or insight |
| `/api/vera/briefing` | `GET` | 30-second live daily crypto market audio briefing |
| `/api/watchlists` | `GET`, `POST`, `DELETE` | Owner-scoped watchlist management |
| `/api/alerts` | `GET`, `POST` | Owner-scoped USD price alerts |
| `/api/alerts/[id]` | `DELETE` | Delete owner-scoped alert |
| `/api/alerts/evaluate` | `POST` | Evaluate active alerts against live CMC quotes |
| `/api/telegram/webhook` | `POST` | Verified Telegram bot webhook handler |

---

## 4. Automated Test Coverage

Run `npm test` (Vitest) to execute all 9 test files (39 tests):
- `tests/unit/auth.test.ts` : EIP-55 checksumming, EIP-4361 SIWE, Solana SIWS, nonce replay protection, HMAC sessions, guest quota, and strict per-wallet research isolation
- `tests/unit/trader-drawings.test.ts` : Long/Short Risk-Reward math, trendline move %, zone range %, and time-to-logical chart projection
- `tests/unit/risk-xray.test.ts` : Deterministic 5-check Coin Safety & Risk X-Ray scoring
- `tests/unit/analytics.test.ts` : `decimal.js` financial calculations
- `tests/unit/vera.test.ts` : VERA sector scoring and anomaly classification
- `tests/unit/evidence-validator.test.ts` : Evidence claim validation
- `tests/unit/resolver.test.ts` : CoinMarketCap ID resolution
- `tests/unit/alerts.test.ts` : Threshold & cooldown alert evaluation
- `tests/integration/research-and-telegram.test.ts` : End-to-end research pipeline and Telegram webhook routing
