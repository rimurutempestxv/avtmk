<div align="center">

<img src="./public/brand/avt-logo.jpg" alt="AVT Logo" width="84" style="border-radius: 18px;" />
&nbsp;&nbsp;&nbsp;&nbsp;
<img src="./public/brand/vera-logo.jpg" alt="VERA Logo" width="84" style="border-radius: 999px;" />

# AVT (Ask · Verify · Trust)

**Understand crypto without the guesswork. Ask in plain English, check live CoinMarketCap data, plan trades visually, and talk live with VERA.**

[![Live App](https://img.shields.io/badge/Live_App-avtmk.vercel.app-10B981?style=for-the-badge)](https://avtmk.vercel.app)
[![Built By](https://img.shields.io/badge/Built_by-@rimtempestsx-0a0a0c?style=for-the-badge&logo=x)](https://x.com/rimtempestsx)
[![Hackathon](https://img.shields.io/badge/CoinMarketCap_Hackathon-Round_2-38BDF8?style=for-the-badge)](https://avtmk.vercel.app)

</div>

---

## What is AVT?

**AVT (Ask · Verify · Trust)** is an autonomous, evidence-backed cryptocurrency intelligence platform and talking voice assistant (**VERA**) built for the **CoinMarketCap API Hackathon (Round 2)** under the **AI Agents and Automation** track.

Most crypto AI apps guess numbers or dump raw jargon on beginners. AVT takes a different path:

1. **Ask** any crypto question in plain English by typing or talking aloud to **VERA**.
2. **Verify** every single price, percentage, drawdown, and volatility figure against live **CoinMarketCap Pro API** data using deterministic backend `decimal.js` math.
3. **Trust** the answer by opening the **Source Check** drawer on any claim, exporting a shareable **Proof Card PNG**, inspecting smart-contract addresses, or planning setups right on interactive **TradingView** candlestick charts.

---

## Flagship Capabilities

| Area | What It Does |
| --- | --- |
| **VERA Autonomous Market Guide (`/vera`)** | Watches the top 100 coins continuously, scores 8 crypto groups from `0` to `100` across 7 live checks, distinguishes **Whole Group Rising** from **Just 1 Coin Pumping** and **Quiet Buying**, and surfaces official **CMC Categories** plus an **Attention Radar** (Most Visited & Trending Now). |
| **VERA Talking Voice & Autopilot** | Movable orbital voice dock available on every screen. Powered by Gemini conversational reasoning and **Gemini TTS (`Kore`, `Aoede`, `Zephyr`, `Puck`)**. Explains any crypto concept or current screen in everyday English AND executes real app actions (open any coin chart in Simple or Trader mode, compare 2 to 5 coins, add to Watchlist, or create live USD price alerts). |
| **30-Second Daily Market Briefing** | One-tap daily spoken audio briefing on the Overview page summarizing live Bitcoin move, official CMC Fear & Greed mood, strongest crypto group, and top trending coin with live audio frequency bars. |
| **Dual-Mode Asset Charts (`/assets/[cmcId]`)** | **Simple Mode**: smooth elastic Catmull-Rom scrubbable price curve with 420ms window morphing and pull-to-refresh rebound. **Trader Mode**: official **TradingView Lightweight Charts** with genuine CMC OHLCV candlesticks, Hollow/Area styles, SMA 7, SMA 20, EMA 50, Volume histogram, Support/Resistance levels, zoom/pan, and a full **Drawing & Trade-Planning Studio** (Buy/Target/Stop/Watch dots, trendlines with `% move`, horizontal levels, supply/demand boxes, pattern circles, and draggable **Long/Short Risk-Reward** position boxes that auto-save per wallet and coin). |
| **5-Check Coin Safety & Risk X-Ray** | Deterministic `0` to `100` stability score on every coin detail page evaluating Market Size, Liquidity Depth, Daily Price Stability, Drawdown Cushion, and Supply Dilution, paired with official CMC metadata, verified links, and verified smart-contract addresses. |
| **Ask AVT Research & Shareable Proof Card (`/research`)** | Natural-language Q&A backed by allowlisted Gemini tools, `decimal.js` backend arithmetic, plain-English **Key Numbers at a Glance**, claim-by-claim **Check Source** drawer, and 1-click **1200x675 Proof Card PNG** download + X share. |
| **Aligned Multi-Coin Comparison (`/compare`)** | Compare 2 to 5 coins over identical dates (`7D` to `1Y`) showing how `$100` invested in each would have grown in Simple or Trader mode. |
| **Per-Wallet Private Profiles (`/profile`, `/login`)** | Off-chain **EIP-4361 (SIWE)** and native **Solana SIWS (`provider.signIn`)** test-wallet sign-in with zero gas fees. Every wallet gets its own private profile, private search history, private evidence checks, private watchlist, private price alerts, and private chart drawings. |
| **Telegram Bot Intelligence** | Webhook-verified Telegram commands (`/market`, `/price`, `/analyze`, `/compare`, `/watch`, `/alert`) powered by the exact same backend services. |

---

## Live CoinMarketCap Pro API Integrations

AVT connects directly to live CoinMarketCap Pro endpoints via `src/integrations/cmc/client.ts` (server-side only, never exposed to browsers):

- `/v1/cryptocurrency/map` : Resolve coin symbols and names to stable CMC IDs
- `/v1/cryptocurrency/listings/latest` : Top market rankings, bubbles, gainers/decliners, and VERA sector scoring
- `/v2/cryptocurrency/quotes/latest` : Real-time coin quotes and alert evaluation
- `/v2/cryptocurrency/quotes/historical` : Historical price series for normalized comparison
- `/v2/cryptocurrency/ohlcv/historical` : Genuine Open/High/Low/Close/Volume candlestick data for TradingView Trader mode
- `/v2/cryptocurrency/info` : Official coin descriptions, website/explorer links, and verified smart-contract addresses
- `/v1/cryptocurrency/categories` : Official CoinMarketCap sector categories
- `/v1/cryptocurrency/trending/most-visited` & `/v1/cryptocurrency/trending/latest` : VERA Attention Radar
- `/v3/fear-and-greed/latest` & `/v3/fear-and-greed/historical` : Official CoinMarketCap Crypto Fear & Greed mood gauge
- `/v1/global-metrics/quotes/latest` : Total crypto market cap, 24h volume, and BTC dominance

---

## Tech Stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript (strict mode)
- **Charts & Visuals:** TradingView `lightweight-charts`, custom elastic Catmull-Rom curves, Tailwind CSS v4, Motion / Animate UI
- **AI & Voice:** Google Gen AI SDK (`@google/genai`), Gemini function calling, Gemini TTS (`Kore`, `Aoede`, `Zephyr`, `Puck`)
- **Database & State:** Managed Neon PostgreSQL, Prisma ORM, TanStack Query, Zod, `decimal.js`
- **Web3 Auth:** EIP-4361 SIWE (`@noble/curves`, `@noble/hashes` EIP-55 checksum), EIP-6963 multi-wallet discovery, native Solana SIWS (`tweetnacl`, `bs58`)
- **Testing:** Vitest (9 test files, 39 automated unit & integration tests)

---

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env` and set your server-side keys:
```bash
cp .env.example .env
```
Required keys: `CMC_API_KEY`, `GEMINI_API_KEY`, `DATABASE_URL`, `AUTH_SECRET` (optional: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`).

> **Security Note:** Never commit `.env` or expose API keys with `NEXT_PUBLIC_` prefixes. When testing Web3 sign-in, always use a test or burner wallet.

### 3. Push Prisma schema and run locally
```bash
npm run db:generate
npm run db:push
npm run dev
```

### 4. Verify types and tests
```bash
npm run typecheck
npm test
```

---

## Documentation Directory

- [docs/CAPABILITIES.md](./docs/CAPABILITIES.md) : Full plain-English and technical guide to every page, feature, chart tool, and VERA capability
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) : System architecture, API route map, database schema, and per-wallet isolation model
- [docs/ANIMATION_BRIEF.md](./docs/ANIMATION_BRIEF.md) : Complete storyboard, visual palette, timing beats, voiceover script, and prompt brief for producing animations about AVT & VERA
- [docs/DEMO_SCRIPT.md](./docs/DEMO_SCRIPT.md) : Three-minute walkthrough for demos and hackathon judging
- [docs/CMC_ENDPOINT_AUDIT.md](./docs/CMC_ENDPOINT_AUDIT.md) : Live CoinMarketCap API endpoint verification log
- [docs/API_ACCESS_REPORT.md](./docs/API_ACCESS_REPORT.md) : Provider verification report

---

<div align="center">
Built by <a href="https://x.com/rimtempestsx">@rimtempestsx</a> · Live at <a href="https://avtmk.vercel.app">avtmk.vercel.app</a>
</div>
