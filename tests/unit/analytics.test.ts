import { describe, expect, it } from "vitest";
import {
  calculateMarketCapChange,
  calculatePercentageReturn,
  calculateRelativePerformance,
  calculateVolumeChange,
  calculateVolumeRatio,
  calculateZScore,
} from "@/src/modules/analytics/calculations";

const WINDOW = {
  periodStart: "2026-11-03T00:00:00Z",
  periodEnd: "2026-12-03T00:00:00Z",
  evidenceIds: ["ev_001", "ev_002"],
};

describe("deterministic analytics engine", () => {
  it("computes exact percentage return using Decimal.js", () => {
    const res = calculatePercentageReturn({
      startPrice: "80000.00",
      endPrice: "92000.00",
      ...WINDOW,
    });

    expect(res.status).toBe("VERIFIED");
    expect(res.value).toBe("15.0000");
    expect(res.unit).toBe("%");
    expect(res.evidenceIds).toEqual(["ev_001", "ev_002"]);
  });

  it("returns UNAVAILABLE for zero, negative, or missing start prices", () => {
    expect(
      calculatePercentageReturn({ startPrice: "0", endPrice: "100", ...WINDOW })
        .status
    ).toBe("UNAVAILABLE");
    expect(
      calculatePercentageReturn({
        startPrice: "-10",
        endPrice: "100",
        ...WINDOW,
      }).status
    ).toBe("UNAVAILABLE");
    expect(
      calculatePercentageReturn({
        startPrice: null,
        endPrice: "100",
        ...WINDOW,
      }).status
    ).toBe("UNAVAILABLE");
  });

  it("computes relative performance between two returns", () => {
    const res = calculateRelativePerformance({
      returnA: "15.25",
      returnB: "8.75",
      ...WINDOW,
    });

    expect(res.status).toBe("VERIFIED");
    expect(res.value).toBe("6.5000");
    expect(res.unit).toBe("percentage_points");
  });

  it("handles volume change and rejects zero previous volume", () => {
    const valid = calculateVolumeChange({
      previousVolume: "1000000",
      currentVolume: "1250000",
      ...WINDOW,
    });
    expect(valid.status).toBe("VERIFIED");
    expect(valid.value).toBe("25.0000");

    const invalid = calculateVolumeChange({
      previousVolume: "0",
      currentVolume: "1250000",
      ...WINDOW,
    });
    expect(invalid.status).toBe("UNAVAILABLE");
  });

  it("computes volume ratio against historical average", () => {
    const res = calculateVolumeRatio({
      currentVolume: "300",
      historicalVolumes: ["100", "200", "300"],
      ...WINDOW,
    });

    expect(res.status).toBe("VERIFIED");
    expect(res.value).toBe("1.5000");
  });

  it("computes market cap change", () => {
    const res = calculateMarketCapChange({
      startMarketCap: "1000000000000",
      endMarketCap: "1100000000000",
      ...WINDOW,
    });

    expect(res.status).toBe("VERIFIED");
    expect(res.value).toBe("10.0000");
  });

  it("computes z-score and returns UNAVAILABLE when SD is zero or sample is too small", () => {
    const valid = calculateZScore({
      observation: "20",
      baseline: ["10", "10", "12", "14", "14"],
      ...WINDOW,
    });
    expect(valid.status).toBe("VERIFIED");
    expect(Number(valid.value)).toBeGreaterThan(4);

    const zeroSd = calculateZScore({
      observation: "10",
      baseline: ["10", "10", "10", "10", "10"],
      ...WINDOW,
    });
    expect(zeroSd.status).toBe("UNAVAILABLE");

    const smallSample = calculateZScore({
      observation: "20",
      baseline: ["10", "12"],
      ...WINDOW,
    });
    expect(smallSample.status).toBe("UNAVAILABLE");
  });
});
