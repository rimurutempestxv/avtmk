import { describe, expect, it } from "vitest";
import { computeCoinRiskXray } from "@/src/modules/assets/risk-xray";
import type {
  AssetProfileInfo,
  AssetQuote,
  HistoricalQuotePoint,
} from "@/src/shared/types";

describe("Coin Safety & Risk X-Ray", () => {
  it("rates a large, liquid, mature coin with steady candles as Calm", () => {
    const quote: AssetQuote = {
      cmcId: 1,
      name: "Bitcoin",
      symbol: "BTC",
      rank: 1,
      priceUsd: "50000",
      marketCapUsd: "1000000000000",
      volume24hUsd: "35000000000",
      percentChange1h: 0.2,
      percentChange24h: 1.4,
      percentChange7d: 3.1,
      quoteTimestamp: "2026-12-08T00:00:00Z",
      retrievedAt: "2026-12-08T00:00:00Z",
      source: "coinmarketcap",
      dataMode: "LIVE",
    };

    const info: AssetProfileInfo = {
      cmcId: 1,
      name: "Bitcoin",
      symbol: "BTC",
      slug: "bitcoin",
      category: "coin",
      description: "Bitcoin is a decentralized peer-to-peer currency.",
      logo: null,
      notice: null,
      tags: ["pow"],
      dateLaunched: "2010-07-13T00:00:00Z",
      urls: {
        website: ["https://bitcoin.org"],
        twitter: ["https://x.com/bitcoin"],
        technicalDoc: ["https://bitcoin.org/bitcoin.pdf"],
        sourceCode: ["https://github.com/bitcoin/bitcoin"],
        explorer: ["https://mempool.space"],
        reddit: [],
      },
      contracts: [],
      dataMode: "LIVE",
    };

    const points: HistoricalQuotePoint[] = [49000, 49200, 49500, 49700, 49900, 50000].map(
      (p, i) => ({
        cmcId: 1,
        timestamp: `2026-12-0${i + 1}T00:00:00Z`,
        priceUsd: String(p),
        openUsd: String(p - 150),
        highUsd: String(p + 200),
        lowUsd: String(p - 250),
        closeUsd: String(p),
        volume24hUsd: "30000000000",
        marketCapUsd: "990000000000",
        retrievedAt: "2026-12-08T00:00:00Z",
        source: "coinmarketcap",
        dataMode: "LIVE",
      })
    );

    const report = computeCoinRiskXray({ quote, info, points });
    expect(report.checks).toHaveLength(5);
    expect(report.level).toBe("CALM");
    expect(report.overallScore).toBeGreaterThanOrEqual(75);
  });

  it("flags a tiny illiquid newly launched coin with wild swings and a CMC notice as High Risk", () => {
    const quote: AssetQuote = {
      cmcId: 99999,
      name: "WildMicro",
      symbol: "WLDM",
      rank: 2400,
      priceUsd: "0.002",
      marketCapUsd: "2000000",
      volume24hUsd: "250000",
      percentChange1h: 12,
      percentChange24h: 48,
      percentChange7d: 140,
      quoteTimestamp: "2026-12-08T00:00:00Z",
      retrievedAt: "2026-12-08T00:00:00Z",
      source: "coinmarketcap",
      dataMode: "LIVE",
    };

    const info: AssetProfileInfo = {
      cmcId: 99999,
      name: "WildMicro",
      symbol: "WLDM",
      slug: "wildmicro",
      category: "token",
      description: "",
      logo: null,
      notice: "Smart contract has unverified mint permissions.",
      tags: [],
      dateLaunched: "2026-11-20T00:00:00Z",
      urls: {
        website: [],
        twitter: [],
        technicalDoc: [],
        sourceCode: [],
        explorer: [],
        reddit: [],
      },
      contracts: [{ address: "0x123", platform: "Ethereum" }],
      dataMode: "LIVE",
    };

    const points: HistoricalQuotePoint[] = [0.0008, 0.0021, 0.0011, 0.0032, 0.0014, 0.002].map(
      (p, i) => ({
        cmcId: 99999,
        timestamp: `2026-12-0${i + 1}T00:00:00Z`,
        priceUsd: String(p),
        volume24hUsd: "200000",
        marketCapUsd: "2000000",
        retrievedAt: "2026-12-08T00:00:00Z",
        source: "coinmarketcap",
        dataMode: "LIVE",
      })
    );

    const report = computeCoinRiskXray({ quote, info, points });
    expect(report.level).toBe("HIGH_RISK");
    expect(report.overallScore).toBeLessThan(45);
  });
});
