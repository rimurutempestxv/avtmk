# Three-Minute Demo Script — Verity Markets (AVT)

Goal: Prove the core promise ("Know the market. Verify the signal.") in under 3 minutes without wasting the opening minute on a UI tour.

1. **Ask (0:00–0:25):** Open AI Research and submit: *"Compare BTC and ETH over the last 30 days. Which performed better?"*
2. **Retrieve (0:25–0:55):** Show live stage transitions (`PLANNING → RETRIEVING → NORMALIZING → CALCULATING → VALIDATING → COMPLETED`) resolving BTC (`cmcId: 1`) and ETH (`cmcId: 1027`) via CoinMarketCap.
3. **Calculate (0:55–1:30):** Show the normalized performance comparison chart and the deterministic `decimal.js` return calculation inputs and formula.
4. **Verify (1:30–2:05):** Open a `VERIFIED` finding in the Evidence Drawer and inspect its backend-generated `evidenceId`, CMC endpoint, source timestamp, and retrieval timestamp.
5. **Explain (2:05–2:30):** Highlight Gemini's concise summary alongside explicit data-quality limitations and absence of unsupported speculation.
6. **Extend (2:30–2:55):** Run `/compare BTC ETH` (or `/analyze BTC`) in Telegram to prove the exact same backend research engine powers both interfaces.
