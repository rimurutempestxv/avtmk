import { describe, expect, it } from "vitest";
import { computeVeraIntelligenceFromQuotes } from "@/src/modules/vera/engine";
import type { AssetQuote, GlobalMarketSnapshot } from "@/src/shared/types";

function makeQuote(overrides: Partial<AssetQuote> & { cmcId: number; symbol: string; name: string }): AssetQuote {
  const now = new Date().toISOString();
  return {
    cmcId: overrides.cmcId,
    symbol: overrides.symbol,
    name: overrides.name,
    rank: overrides.rank ?? 10,
    priceUsd: overrides.priceUsd ?? "100.00",
    marketCapUsd: overrides.marketCapUsd ?? "10000000000",
    volume24hUsd: overrides.volume24hUsd ?? "500000000",
    volumeChange24h: overrides.volumeChange24h ?? 15,
    percentChange1h: overrides.percentChange1h ?? 0.5,
    percentChange24h: overrides.percentChange24h ?? 2.0,
    percentChange7d: overrides.percentChange7d ?? 5.0,
    percentChange30d: overrides.percentChange30d ?? 10.0,
    tags: overrides.tags ?? [],
    quoteTimestamp: now,
    retrievedAt: now,
    source: "coinmarketcap",
    dataMode: "DEMO_FIXTURE",
  };
}

const mockGlobal: GlobalMarketSnapshot = {
  totalMarketCapUsd: "3200000000000",
  totalVolume24hUsd: "120000000000",
  btcDominance: 56.5,
  ethDominance: 12.1,
  activeCryptocurrencies: 10000,
  totalMarketCapChange24h: 1.5,
  quoteTimestamp: new Date().toISOString(),
  retrievedAt: new Date().toISOString(),
  source: "coinmarketcap",
  dataMode: "DEMO_FIXTURE",
};

const mockMeta = {
  global: {
    endpoint: "/v1/global-metrics/quotes/latest",
    requestParams: {},
    retrievedAt: new Date().toISOString(),
    sourceTimestamp: new Date().toISOString(),
    credits: 0,
    cacheHit: false,
    dataMode: "DEMO_FIXTURE" as const,
  },
  listings: {
    endpoint: "/v1/cryptocurrency/listings/latest",
    requestParams: { start: 1, limit: 100 },
    retrievedAt: new Date().toISOString(),
    sourceTimestamp: new Date().toISOString(),
    credits: 0,
    cacheHit: false,
    dataMode: "DEMO_FIXTURE" as const,
  },
};

describe("VERA — Sector Rotation, Breadth & Anomaly Engine", () => {
  it("distinguishes broad-based sector strength from a single-coin narrow pump", () => {
    const listings: AssetQuote[] = [
      // Benchmark BTC
      makeQuote({ cmcId: 1, symbol: "BTC", name: "Bitcoin", marketCapUsd: "1900000000000", percentChange24h: 1.0, percentChange7d: 2.0 }),
      // Broad Strength Sector: DeFi & Perps (all 3 advancing strongly with volume expansion)
      makeQuote({ cmcId: 32196, symbol: "HYPE", name: "Hyperliquid", percentChange24h: 8.5, percentChange7d: 18.0, volumeChange24h: 65 }),
      makeQuote({ cmcId: 7083, symbol: "UNI", name: "Uniswap", percentChange24h: 6.2, percentChange7d: 11.0, volumeChange24h: 48 }),
      makeQuote({ cmcId: 7278, symbol: "AAVE", name: "Aave", percentChange24h: 5.8, percentChange7d: 9.5, volumeChange24h: 42 }),
      // Narrow Single-Coin Pump Sector: Memes (1 coin pumping +24%, 3 coins red)
      makeQuote({ cmcId: 24478, symbol: "PEPE", name: "Pepe", percentChange24h: 24.0, percentChange7d: 12.0, volumeChange24h: 90 }),
      makeQuote({ cmcId: 74, symbol: "DOGE", name: "Dogecoin", percentChange24h: -2.4, percentChange7d: -4.0, volumeChange24h: -10 }),
      makeQuote({ cmcId: 5994, symbol: "SHIB", name: "Shiba Inu", percentChange24h: -3.1, percentChange7d: -5.5, volumeChange24h: -15 }),
      makeQuote({ cmcId: 23095, symbol: "BONK", name: "Bonk", percentChange24h: -4.2, percentChange7d: -8.0, volumeChange24h: -18 }),
    ];

    const vera = computeVeraIntelligenceFromQuotes({
      listings,
      global: mockGlobal,
      meta: mockMeta,
    });

    expect(vera.engineName).toBe("VERA");

    const defi = vera.sectors.find((s) => s.id === "defi-perps");
    const memes = vera.sectors.find((s) => s.id === "memes");

    expect(defi?.regime).toBe("BROAD_STRENGTH");
    expect(defi?.metrics.breadth24hPct).toBe(100);
    expect(memes?.regime).toBe("NARROW_LEADER");
    expect(memes?.metrics.breadth24hPct).toBe(25);
    expect(memes?.regimeExplanation).toContain("PEPE");
    expect((defi?.compositeScore ?? 0)).toBeGreaterThan(memes?.compositeScore ?? 0);
  });

  it("detects quiet accumulation-like signals (rising volume with muted price) and weakening assets", () => {
    const listings: AssetQuote[] = [
      makeQuote({ cmcId: 1, symbol: "BTC", name: "Bitcoin", marketCapUsd: "1900000000000", percentChange24h: 1.0, percentChange7d: 2.0 }),
      // Quiet accumulation candidate: +85% volume surge, 14% MC turnover, flat +1.2% price
      makeQuote({
        cmcId: 1975,
        symbol: "LINK",
        name: "Chainlink",
        marketCapUsd: "10000000000",
        volume24hUsd: "1400000000",
        volumeChange24h: 85,
        percentChange24h: 1.2,
        percentChange7d: 3.1,
      }),
      // Weakening asset across 24h & 7d
      makeQuote({
        cmcId: 6636,
        symbol: "DOT",
        name: "Polkadot",
        percentChange24h: -6.8,
        percentChange7d: -12.4,
        volumeChange24h: -22,
      }),
    ];

    const vera = computeVeraIntelligenceFromQuotes({
      listings,
      global: mockGlobal,
      meta: mockMeta,
    });

    expect(vera.accumulationSignals.some((s) => s.symbol === "LINK")).toBe(true);
    expect(vera.weakeningSignals.some((s) => s.symbol === "DOT")).toBe(true);

    // Every sector factor must remain bounded [0, 100]
    for (const sec of vera.sectors) {
      expect(sec.compositeScore).toBeGreaterThanOrEqual(0);
      expect(sec.compositeScore).toBeLessThanOrEqual(100);
      for (const score of Object.values(sec.factors)) {
        expect(score).toBeGreaterThanOrEqual(0);
        expect(score).toBeLessThanOrEqual(100);
      }
    }
  });
});
