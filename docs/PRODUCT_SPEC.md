# Product Specification — Verity Markets (AVT)

**Tagline:** Know the market. Verify the signal.  
**Hackathon:** CoinMarketCap API Hackathon, Round 2 (18 Nov – 9 Dec 2026, 23:59 UTC)  
**Primary Track:** AI Agents and Automation

## Core Promise
Users ask crypto market questions in plain language and receive concise, inspectable reports where every numerical finding maps to CoinMarketCap source data, source & retrieval timestamps, deterministic backend formulas, and explicit limitations.

## Primary MVP Workflows
1. **AI Market Research:** Natural-language input → allowlisted Gemini tool selection → CMC ID resolution & retrieval → backend `decimal.js` arithmetic → evidence validation → report + evidence drawer.
2. **Asset Comparison:** 2–5 CMC-resolved assets over a bounded historical window (up to 365 days), aligned timestamps, normalized chart, reproducible returns, and disclosed missing observations.
3. **Telegram Intelligence:** HTTPS webhook with secret-token verification, `update_id` deduplication, core commands (`/market`, `/price`, `/analyze`, `/compare`, `/watch`, `/watchlist`, `/alert`, `/alerts`) calling the shared research engine, plus one basic USD price-threshold alert workflow.

## Explicitly Out of Scope
- Wallet custody, private keys, or transaction signing
- Trade execution, copy trading, or order placement
- Portfolio accounting and tax reporting
- Unverified manipulation, whale, or insider-activity claims
- Social scraping or large multi-agent swarms
- Guaranteed price predictions or personalized financial advice
