import { describe, expect, it } from "vitest";
import {
  buildDefaultTradeSetup,
  computeMoveMetrics,
  computeTradeMetrics,
  computeZoneRange,
  estimateBarStepSeconds,
  logicalIndexToTime,
  timeToLogicalIndex,
} from "@/components/charts/trader-drawings";

describe("trader-drawings trade math and coordinate mapping", () => {
  it("computes accurate Long trade reward, risk, and R:R", () => {
    const res = computeTradeMetrics({
      type: "long",
      entryPrice: 100,
      targetPrice: 115,
      stopPrice: 95,
    });
    expect(res.isValid).toBe(true);
    expect(res.rewardDollar).toBeCloseTo(15, 6);
    expect(res.riskDollar).toBeCloseTo(5, 6);
    expect(res.rewardPct).toBeCloseTo(15, 6);
    expect(res.riskPct).toBeCloseTo(5, 6);
    expect(res.riskReward).toBeCloseTo(3, 6);
  });

  it("computes accurate Short trade reward, risk, and R:R", () => {
    const res = computeTradeMetrics({
      type: "short",
      entryPrice: 50,
      targetPrice: 40,
      stopPrice: 55,
    });
    expect(res.isValid).toBe(true);
    expect(res.rewardDollar).toBeCloseTo(10, 6);
    expect(res.riskDollar).toBeCloseTo(5, 6);
    expect(res.rewardPct).toBeCloseTo(20, 6);
    expect(res.riskPct).toBeCloseTo(10, 6);
    expect(res.riskReward).toBeCloseTo(2, 6);
  });

  it("flags inverted setups as invalid with null R:R", () => {
    const res = computeTradeMetrics({
      type: "long",
      entryPrice: 100,
      targetPrice: 90,
      stopPrice: 105,
    });
    expect(res.isValid).toBe(false);
    expect(res.riskReward).toBeNull();
  });

  it("builds a sensible 1:2 default Long and Short trade box", () => {
    const longBox = buildDefaultTradeSetup({
      id: "t1",
      type: "long",
      entryAnchor: { time: 1_700_000_000, price: 40 },
      spanSeconds: 86_400 * 6,
      priceRangeHint: 12,
    });
    const longMetrics = computeTradeMetrics(longBox);
    expect(longMetrics.isValid).toBe(true);
    expect(longMetrics.riskReward).toBeCloseTo(2, 2);
    expect(longBox.endTime).toBeGreaterThan(longBox.startTime);

    const shortBox = buildDefaultTradeSetup({
      id: "t2",
      type: "short",
      entryAnchor: { time: 1_700_000_000, price: 40 },
      spanSeconds: 86_400 * 6,
      priceRangeHint: 12,
    });
    const shortMetrics = computeTradeMetrics(shortBox);
    expect(shortMetrics.isValid).toBe(true);
    expect(shortMetrics.riskReward).toBeCloseTo(2, 2);
  });

  it("computes trendline move and zone range percentages", () => {
    const move = computeMoveMetrics(20, 25);
    expect(move.deltaDollar).toBeCloseTo(5, 6);
    expect(move.deltaPct).toBeCloseTo(25, 6);

    const zone = computeZoneRange(25, 20);
    expect(zone.high).toBe(25);
    expect(zone.low).toBe(20);
    expect(zone.rangePct).toBeCloseTo(25, 6);
  });

  it("round-trips time and logical index inside history and in future whitespace", () => {
    const times = [1000, 2000, 3000, 4000, 5000];
    const step = estimateBarStepSeconds(times);
    expect(step).toBe(1000);

    // Inside range (midpoint between bar 1 and 2)
    const logicalMid = timeToLogicalIndex(2500, times, step);
    expect(logicalMid).toBeCloseTo(1.5, 6);
    expect(logicalIndexToTime(logicalMid, times, step)).toBeCloseTo(2500, 6);

    // Future whitespace beyond last candle
    const logicalFuture = timeToLogicalIndex(7500, times, step);
    expect(logicalFuture).toBeCloseTo(6.5, 6);
    expect(logicalIndexToTime(logicalFuture, times, step)).toBeCloseTo(7500, 6);

    // Before first candle
    const logicalPast = timeToLogicalIndex(500, times, step);
    expect(logicalPast).toBeCloseTo(-0.5, 6);
    expect(logicalIndexToTime(logicalPast, times, step)).toBeCloseTo(500, 6);
  });
});
