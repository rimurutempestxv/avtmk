import { describe, expect, it } from "vitest";
import {
  computeCoinRealityBrief,
  computeTypicalDailyMovePct,
  countDrawdownEpisodes,
  selectPracticeScenario,
  summarizePracticeRun,
} from "@/src/modules/assets/practice-reality";
import type {
  AssetIdentity,
  AssetQuote,
  HistoricalQuotePoint,
} from "@/src/shared/types";

const MOCK_ASSET: AssetIdentity = {
  cmcId: 5426,
  name: "Solana",
  symbol: "SOL",
  slug: "solana",
  rank: 7,
  isActive: true,
};

const MOCK_QUOTE: AssetQuote = {
  cmcId: 5426,
  symbol: "SOL",
  name: "Solana",
  priceUsd: "60.51",
  marketCapUsd: "35900000000",
  volume24hUsd: "2800000000",
  percentChange1h: 0.2,
  percentChange24h: 1.4,
  percentChange7d: -16,
  percentChange30d: -30,
  quoteTimestamp: "2026-12-09T00:00:00.000Z",
  retrievedAt: "2026-12-09T00:00:00.000Z",
  source: "coinmarketcap",
  dataMode: "LIVE",
};

function makeSeries(prices: number[]): HistoricalQuotePoint[] {
  const startMs = Date.parse("2025-12-09T00:00:00.000Z");
  return prices.map((p, idx) => ({
    cmcId: 5426,
    timestamp: new Date(startMs + idx * 86_400_000).toISOString(),
    priceUsd: String(p),
    closeUsd: String(p),
    openUsd: String(p),
    highUsd: String(p * 1.02),
    lowUsd: String(p * 0.98),
    volume24hUsd: "1000000",
    marketCapUsd: "1000000000",
    retrievedAt: "2026-12-09T00:00:00.000Z",
    source: "coinmarketcap",
    dataMode: "LIVE",
  }));
}

describe("Plain-English Coin Reality Brief & $100 Practice Simulator", () => {
  it("counts distinct 50% drawdown episodes accurately", () => {
    // Drops 55% once (100 -> 45), recovers to 70 (+55% off trough), then drops 50% again (70 -> 35)
    const prices = [100, 90, 60, 45, 52, 65, 70, 50, 35, 40];
    expect(countDrawdownEpisodes(prices, 50)).toBe(2);
    expect(countDrawdownEpisodes([100, 95, 92, 98, 102], 25)).toBe(0);
  });

  it("translates daily move into real dollars on $100 and builds plain-English brief", () => {
    // ~3.5% daily moves + a 55% crash
    const prices = [
      120, 116, 120, 115, 119, 114, 110, 95, 80, 54, 58, 62, 60, 62, 60.51,
    ];
    const brief = computeCoinRealityBrief({
      asset: MOCK_ASSET,
      quote: MOCK_QUOTE,
      historyPoints: makeSeries(prices),
      fearAndGreed: {
        value: 14,
        classification: "Extreme Fear",
        updatedAt: "2026-12-09T00:00:00.000Z",
        history: [],
        dataMode: "LIVE",
      },
    });

    expect(brief.avgDailyMovePct).toBeGreaterThan(2);
    expect(brief.dailyDollarMoveOn100).toBeCloseTo(brief.avgDailyMovePct, 5);
    expect(brief.sizeLabel).toBe("Large");
    expect(brief.sizeSentence).toContain("$35.9 billion");
    expect(brief.sizeSentence).toContain("#7");
    expect(brief.moodValue).toBe(14);
    expect(brief.moodSentence).toContain("14 out of 100");
    expect(brief.drops50Count).toBe(1);
    expect(brief.crashHeadline).toContain("fallen 50% or more once");
  });

  it("computes accurate practice run scorecards vs buy-and-hold", () => {
    const summary = summarizePracticeRun({
      coinName: "Solana",
      symbol: "SOL",
      stakeUsd: 100,
      startPrice: 100,
      endPrice: 80,
      finalUserUsd: 105,
      worstDipPct: -32,
      actions: [
        {
          dayIndex: 10,
          timestamp: "2026-03-01T00:00:00.000Z",
          type: "SELL",
          price: 105,
          portfolioUsd: 105,
        },
      ],
    });

    expect(summary.finalHoldUsd).toBeCloseTo(80, 4);
    expect(summary.diffVsHoldUsd).toBeCloseTo(25, 4);
    expect(summary.nerveHeadline).toContain("+$25.00");
    expect(summary.veraRecapScript).toContain("Solana");
  });

  it("selects worst crash window and typical daily move safely", () => {
    const raw = makeSeries([
      100, 105, 110, 108, 95, 80, 65, 55, 60, 68, 72, 75, 78, 82, 85,
    ]).map((p) => ({ timestamp: p.timestamp, price: Number(p.closeUsd) }));
    const crashSlice = selectPracticeScenario(raw, "crash");
    expect(crashSlice.length).toBeGreaterThanOrEqual(10);
    expect(computeTypicalDailyMovePct([100, 104, 100, 104, 100])).toBeCloseTo(
      3.92,
      1
    );
  });
});
