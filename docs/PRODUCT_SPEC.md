# Product Specification: AVT (Ask · Verify · Trust) & VERA

**Live App:** `https://avtmk.vercel.app`  
**Tagline:** Ask · Verify · Trust  
**Hackathon:** CoinMarketCap API Hackathon, Round 2 (18 Nov to 9 Dec 2026, 23:59 UTC)  
**Primary Track:** AI Agents and Automation  
**Built by:** `@rimtempestsx`

## Core Promise
Users ask crypto market questions in plain English (by typing or speaking aloud to VERA) and receive clear, verifiable answers where every number maps directly to live CoinMarketCap Pro API snapshots, deterministic backend `decimal.js` formulas, and transparent limitations.

## Shipped Workflows
1. **Overview Command Center (`/`):** Live Top 20 coin bubbles, 30-second VERA Daily Market Briefing audio player, official CoinMarketCap Fear & Greed gauge, top 24h gainers/decliners, and VERA Market Watch summary.
2. **VERA Autonomous Market Guide (`/vera`):** Continuous 8-sector scoring (0 to 100 across 7 live checks), market regime detection (Whole Group Rising, Just 1 Coin Pumping, Quiet Buying, Mixed, Cooling Off), official CoinMarketCap Categories, and Attention Radar (Most Visited & Trending Now).
3. **VERA Live Talking Voice & Autopilot:** Movable orbital voice dock on every screen powered by Gemini conversational reasoning and Gemini TTS (`Kore`, `Aoede`, `Zephyr`, `Puck`). Answers questions about crypto or the current screen and executes real actions (navigate to charts in Simple or Trader mode, compare coins, add to Watchlist, create USD price alerts).
4. **AI Market Research & Shareable Proof Card (`/research`):** Plain-English Q&A backed by allowlisted Gemini tools, `decimal.js` math, Key Numbers at a Glance, Check Source audit drawer, Listen button, and 1-click 1200x675 Proof Card PNG export.
5. **Dual-Mode Asset Charts & Trade Planner (`/assets/[cmcId]`):** Smooth elastic Catmull-Rom Simple curve vs official TradingView Lightweight Charts Trader mode with genuine CoinMarketCap OHLCV candlesticks, SMA 7, SMA 20, EMA 50, Volume, Support/Resistance, and interactive drawing tools (Buy/Target/Stop/Watch dots, trendlines with `% move`, horizontal levels, zones, circles, and draggable Long/Short Risk-Reward trade boxes).
6. **5-Check Coin Safety & Risk X-Ray (`/assets/[cmcId]`):** Deterministic 0 to 100 stability score plus official CoinMarketCap descriptions, links, and verified smart-contract addresses.
7. **Aligned Multi-Coin Comparison (`/compare`):** Compare 2 to 5 coins over identical dates (7D to 365D) showing normalized `$100` growth in Simple or Trader view.
8. **Private Per-Wallet Profiles & Test-Wallet Auth (`/profile`, `/login`):** Standard EIP-4361 (SIWE) and native Solana SIWS off-chain sign-in (zero gas, test wallet only) isolating searches, evidence, watchlists, alerts, and chart drawings per wallet.
9. **Telegram Bot Intelligence:** Webhook-authenticated Telegram commands (`/market`, `/price`, `/analyze`, `/compare`, `/watch`, `/alert`) powered by the same backend engine.

## Explicitly Out of Scope
- Wallet custody, private keys, token approvals, or on-chain transaction signing
- Automated trade execution or order routing
- Guaranteed price predictions or personalized financial advice
