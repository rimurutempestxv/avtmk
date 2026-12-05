# AVT — Verity Markets

**Know the market. Verify the signal.**

Verity Markets (`AVT`) is an evidence-backed cryptocurrency market research assistant built for the **CoinMarketCap API Hackathon (Round 2)** — primary track: **AI Agents and Automation**.

Unlike generic AI crypto dashboards, every numerical finding in Verity Markets is traceable to:
- Verified CoinMarketCap Pro API source data resolved by stable **CMC IDs**
- Retrieval timestamp and source quote timestamp
- Deterministic backend `decimal.js` formulas and calculation inputs
- Persisted `EvidenceRecord` and `CalculationRecord` entries in PostgreSQL

## Architecture & Tech Stack

- **Web & API:** Next.js App Router, React, TypeScript (modular monolith)
- **Styling & Charts:** Tailwind CSS, Recharts, TanStack Query
- **Validation & Precision:** Zod, `decimal.js`
- **Database:** PostgreSQL + Prisma ORM
- **AI Agent:** Google Gen AI SDK (`@google/genai`) with allowlisted tools and structured outputs
- **Messaging:** Telegram Bot API webhook sharing the exact same research engine
- **Testing:** Vitest + Playwright

## Core Workflows

1. **AI Market Research:** Natural-language question → Gemini tool selection → CMC retrieval & normalisation → backend `decimal.js` arithmetic → evidence validation → concise sourced report.
2. **Asset Comparison:** Compare 2–5 CMC-resolved assets over aligned historical windows (up to 365 days) with normalized charts and disclosed data gaps.
3. **Telegram Intelligence:** Webhook-verified commands (`/market`, `/price`, `/analyze`, `/compare`, `/watch`, `/alert`) powered by the same backend services.

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env` and populate your server-side credentials:
```bash
cp .env.example .env
```

> **Security Note:** Never commit `.env` or expose `CMC_API_KEY`, `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `DATABASE_URL`, or `AUTH_SECRET` via `NEXT_PUBLIC_` variables.

### 3. Phase 0 API Verification Probe
Verify your CoinMarketCap plan tier, Gemini tool calling, and Telegram bot token against live endpoints:
```bash
npm run phase0:probe
```
Record the verified endpoint results in `docs/CMC_ENDPOINT_AUDIT.md` and `docs/API_ACCESS_REPORT.md`.

### 4. Database Setup (Managed PostgreSQL)
```bash
npm run db:generate
npm run db:push
```

### 5. Run Development Server & Tests
```bash
npm run dev
npm test
npm run typecheck
```

## CoinMarketCap Endpoints (Candidate Shortlist)

Tracked and verified in `docs/CMC_ENDPOINT_AUDIT.md`:
- `/v1/cryptocurrency/map` — Resolve symbols/names to stable CMC IDs
- `/v3/cryptocurrency/quotes/latest` (or `/v2/cryptocurrency/quotes/latest`) — Current quotes
- `/v3/cryptocurrency/quotes/historical` (or `/v2/cryptocurrency/quotes/historical`) — Historical quote series
- `/v1/global-metrics/quotes/latest` — Global market cap, volume, dominance
- `/v1/cryptocurrency/listings/latest` — Bounded market listings
- `/v5/cryptocurrency/ohlcv/historical` (or `/v2/cryptocurrency/ohlcv/historical`) — Historical OHLCV (if entitled)

## Documentation

- `docs/PRODUCT_SPEC.md` — Scope, user journeys, and MVP acceptance criteria
- `docs/ARCHITECTURE.md` — Modular monolith boundaries and research job lifecycle
- `docs/CMC_ENDPOINT_AUDIT.md` — Live CMC endpoint verification log
- `docs/API_ACCESS_REPORT.md` — Phase 0 credential and provider verification report
- `docs/PROGRESS.md` — Six-day execution tracker (3 Dec – 9 Dec 2026)
- `docs/DEMO_SCRIPT.md` — Three-minute hackathon judging walkthrough
