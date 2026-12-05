import { describe, expect, it } from "vitest";
import { shouldTriggerPriceAlert } from "@/src/modules/alerts/service";

describe("price-threshold alert evaluator", () => {
  const now = Date.parse("2026-12-05T12:00:00Z");

  it("triggers ABOVE alert when observed price meets or exceeds threshold", () => {
    expect(
      shouldTriggerPriceAlert({
        operator: "ABOVE",
        thresholdUsd: "95000",
        observedPriceUsd: "96420.50",
        cooldownSeconds: 3600,
        lastTriggeredAt: null,
        active: true,
        nowMs: now,
      })
    ).toBe(true);
  });

  it("triggers BELOW alert when observed price is at or below threshold", () => {
    expect(
      shouldTriggerPriceAlert({
        operator: "BELOW",
        thresholdUsd: "3500",
        observedPriceUsd: "3485.20",
        cooldownSeconds: 3600,
        lastTriggeredAt: null,
        active: true,
        nowMs: now,
      })
    ).toBe(true);
  });

  it("suppresses repeated alerts within the cooldown window", () => {
    const thirtyMinsAgo = new Date(now - 1800 * 1000).toISOString();
    expect(
      shouldTriggerPriceAlert({
        operator: "ABOVE",
        thresholdUsd: "95000",
        observedPriceUsd: "98000",
        cooldownSeconds: 3600,
        lastTriggeredAt: thirtyMinsAgo,
        active: true,
        nowMs: now,
      })
    ).toBe(false);

    const twoHoursAgo = new Date(now - 7200 * 1000).toISOString();
    expect(
      shouldTriggerPriceAlert({
        operator: "ABOVE",
        thresholdUsd: "95000",
        observedPriceUsd: "98000",
        cooldownSeconds: 3600,
        lastTriggeredAt: twoHoursAgo,
        active: true,
        nowMs: now,
      })
    ).toBe(true);
  });

  it("does not trigger when inactive or missing price", () => {
    expect(
      shouldTriggerPriceAlert({
        operator: "ABOVE",
        thresholdUsd: "95000",
        observedPriceUsd: "98000",
        cooldownSeconds: 3600,
        lastTriggeredAt: null,
        active: false,
        nowMs: now,
      })
    ).toBe(false);
  });
});
