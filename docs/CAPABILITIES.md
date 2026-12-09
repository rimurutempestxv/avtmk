# AVT & VERA: Complete Site Capabilities Guide

**Live Production URL:** `https://avtmk.vercel.app`  
**GitHub Repository:** `https://github.com/rimurutempestxv/avtmk`  
**Built by:** `@rimtempestsx` (`https://x.com/rimtempestsx`)

This document describes every page, interactive tool, AI agent workflow, data source, and security control inside **AVT (Ask · Verify · Trust)** and **VERA**.

---

## 1. Brand Ecosystem

- **AVT (Ask · Verify · Trust)** (`public/brand/avt-logo.jpg`, `app/icon.svg`): The core crypto market intelligence workspace. Represented by the **Precision Prism** emblem (architectural `A` frame with an integrated `V` verification notch and `#10B981` emerald tip).
- **VERA** (`public/brand/vera-logo.jpg`): AVT's autonomous market intelligence guide and talking voice assistant. Represented by the **Resonance Mark** emblem (symmetrical pearl-white `V` blades cradling a sky-cyan to indigo pulse diamond and two acoustic radar arcs).

---

## 2. Page-by-Page Capabilities

### 2.1 Overview (`/`)
The live crypto command center designed to orient both complete beginners and active traders in under 10 seconds:
- **Interactive Top 20 Coin Bubbles**: Bubble size reflects market cap; green/red reflects 24h performance. Clicking any bubble opens that coin's detail page.
- **30-Second Daily Market Briefing**: One-tap audio player powered by VERA Voice. Summarizes live Bitcoin price move, official CoinMarketCap Fear & Greed mood, top crypto group, and top trending coin with live Web Audio frequency bars and selectable voices (`Kore`, `Aoede`, `Zephyr`, `Puck`).
- **Official CoinMarketCap Fear & Greed Gauge**: Live 0 to 100 market sentiment meter with historical trend context (`Extreme Fear`, `Fear`, `Neutral`, `Greed`, `Extreme Greed`).
- **Ask AVT Showcase Card**: Cycling plain-English prompt bar that launches directly into `/research`.
- **Top 5 24h Gainers & Decliners**: Live movers linked straight to coin charts.
- **VERA Market Watch Summary**: Live snapshot of the top 3 capital-gaining crypto groups and VERA's highest-conviction signal.
- **Top 20 Coins Live Table**: Sortable/clickable overview with live prices, 24h/7d percentage changes, volume, market cap, and 1-click **Ask AVT** buttons.

### 2.2 VERA Autonomous Market Guide (`/vera`)
VERA continuously analyzes the top 100 cryptocurrencies from CoinMarketCap without waiting for a user prompt:
- **8-Sector Scoring Engine (0 to 100)**: Evaluates 8 crypto groups across 7 transparent checks (group value movement, volume expansion, relative performance vs Bitcoin, multi-window persistence across 24h/7d/30d, standout outperformers, market breadth, and sustained attention).
- **Market Regime Classification**: Clearly distinguishes **Whole Group Rising**, **Just 1 Coin Pumping**, **Quiet Buying** (unusual volume while price stays calm), **Mixed**, and **Cooling Off**.
- **8 One-Click Plain-English Questions**: Instant navigation into Quiet Buying, Group Rotation, Outperformers, Abnormal Volume, and Cooling Off signals, plus 1-click deep dive in `/research`.
- **Official CoinMarketCap Categories**: Live CMC sector breakdown with market cap change and volume deltas.
- **Attention Radar**: Live feeds of CoinMarketCap's **Most Visited** and **Trending Now** coins.

### 2.3 Coin Detail & Dual-Mode Charts (`/assets/[cmcId]`)
Every coin page combines beginner-friendly clarity with real TradingView-grade trader tools:
- **Simple Chart Mode**:
  - Smooth Catmull-Rom spline curve with continuous horizontal price scrubbing.
  - 420ms elastic line morph across `7D`, `30D`, `90D`, and `1Y` windows.
  - Pull-to-refresh elastic rebound gesture.
- **Trader Chart Mode (Official TradingView Lightweight Charts)**:
  - Genuine CoinMarketCap **OHLCV candlesticks**, plus **Hollow Candles** and **Area** modes.
  - Scroll-wheel zoom, click-drag pan, drag price-axis scaling, **Fit** reset, and **Expand (500px)** view.
  - Technical overlays: **SMA 7**, **SMA 20**, **EMA 50**, **Volume Histogram**, and **Support / Resistance** price lines.
  - Live telemetry tiles: SMA 7, SMA 20, Max Drawdown, and Annualized Volatility.
  - **Interactive Drawing & Trade-Planning Studio**:
    - **Pan (`cursor`)**: Zoom, pan, select shapes, and drag any anchor or trade handle.
    - **Dot (`dot`)**: 1-click colored marker pins with tags (`Entry` green, `Target` blue, `Stop` red, `Watch` gold) and exact `$price` pills.
    - **Line (`trendline`)**: Click-drag or 2-click trendline displaying live `% move`.
    - **Level (`hline`)**: Full-width horizontal support/resistance line with draggable price tag.
    - **Box (`rect`)**: Shaded demand/supply zone displaying `% height`.
    - **Circle (`circle`)**: Highlight swing highs, bottoms, or breakout patterns.
    - **Long & Short Trade Planner (`long`, `short`)**: Drops a TradingView-style green Profit zone + red Stop Loss zone with live draggable Target, Entry, Stop, and width handles that automatically recalculate **Target `%`**, **Stop `%`**, and **Risk / Reward (`1 : X.XX`)**.
    - Drawings stay mathematically locked to exact timestamps and prices during zoom/pan (including into future whitespace), support **Undo (`Ctrl+Z`)**, **inline notes**, **color swatches**, **Show/Hide**, and auto-save privately per wallet and coin.
- **5-Check Coin Safety & Risk X-Ray (0 to 100)**:
  - Deterministic, auditable stability report scoring **Market Size**, **Liquidity Depth**, **Daily Stability**, **Drawdown Cushion**, and **Supply Dilution**.
- **Official Coin Info & Verified Smart-Contract Checker**:
  - Plain-English coin description, official website/explorer/docs links, and verified on-chain smart-contract addresses directly from CoinMarketCap `/v2/cryptocurrency/info` so beginners avoid fake tokens.

### 2.4 Ask AVT AI Research (`/research`)
- Ask any crypto question in plain English (powered by Gemini tool calling + backend `decimal.js` computation).
- **Key Numbers at a Glance**: Plain-English metric cards explaining what each number means without developer jargon.
- **Check Source Drawer**: Click any finding to inspect the exact CoinMarketCap endpoint, parameters, timestamps, and underlying math.
- **Shareable Proof Card**: One-click **Copy Summary**, **Download 1200x675 PNG Proof Card** (branded with the AVT Precision Prism emblem and top 3 verified metrics), or **Share on X**.
- **Listen Button**: Have VERA read any research report aloud on demand.

### 2.5 Aligned Multi-Coin Comparison (`/compare`)
- Pick 2 to 5 coins and compare normalized returns over `7D`, `30D`, `90D`, `180D`, or `365D` on identical dates.
- Shows how `$100` invested in each coin would have grown, with Simple and Trader chart views and automatic gap disclosure.
- Supports deep linking via `/compare?ids=1,1027,5426&days=30`.

### 2.6 Sources & Math Check (`/evidence`)
- Private audit ledger showing every verified finding, risk signal, and CoinMarketCap snapshot linked to your connected wallet (or current guest session).
- Searchable and filterable by verification classification (`Verified`, `Risk signal`, `Reported`, `Estimated`, `Unavailable`).

### 2.7 Watchlist & Price Alerts (`/watchlist`)
- Pin favorite coins to your personal watchlist and create live USD price threshold alerts (`ABOVE` / `BELOW`) with cooldown controls.
- Trigger manual alert evaluation against live CoinMarketCap quotes at any time.

### 2.8 Movable VERA Voice Studio & Autopilot (Global Floating Dock)
- Accessible on every page as a **movable orbital voice pill** that users can drag anywhere on screen (position saved across sessions).
- Supports hands-free microphone speech recognition and typed chat, replying aloud with Gemini TTS (`Kore`, `Aoede`, `Zephyr`, `Puck`).
- Screen-aware: knows which page or coin you are currently viewing and explains any metric, indicator, or concept on screen.
- **VERA Autopilot Actions**: Say or type requests like *"Open Hyperliquid in trader view"*, *"Compare BTC, ETH, and SOL over 90 days"*, *"Add Solana to my watchlist"*, or *"Alert me if Bitcoin drops below 80000"* and VERA executes the action directly.

### 2.9 Private Per-Wallet Profile & Test-Wallet Auth (`/profile`, `/login`)
- **Zero-Gas Off-Chain Auth**: Standard **EIP-4361 (SIWE)** with EIP-55 checksummed addresses and EIP-6963 multi-wallet discovery for EVM, plus native **Solana SIWS (`provider.signIn`)** for Phantom and Solflare. Clearly instructs users to use a **test/burner wallet only**.
- **Strict Per-Wallet Isolation**: Each connected wallet gets its own private `/profile` (custom nickname, focus style, preferred VERA voice, copyable address) plus strictly isolated search history, evidence checks, watchlists, alerts, and Trader chart drawings. Switching accounts in MetaMask automatically ends the old session so accounts never mix.
- **Guest Mode**: New visitors get 3 free AI research questions isolated to their browser cookie before connecting a test wallet.

### 2.10 Telegram Bot Integration (`/api/telegram/webhook`)
- Webhook-authenticated Telegram bot sharing the exact same research, comparison, watchlist, and alert backend services (`/market`, `/price`, `/analyze`, `/compare`, `/watch`, `/alert`) with `update_id` deduplication.
