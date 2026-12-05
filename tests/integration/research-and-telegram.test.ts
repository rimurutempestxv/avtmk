import { describe, expect, it } from "vitest";
import { handleTelegramUpdate } from "@/src/integrations/telegram/handler";
import { compareAssetsByIds } from "@/src/modules/market/compare";
import { runResearchJob } from "@/src/modules/research/orchestrator";

describe("end-to-end research orchestrator & Telegram adapter", () => {
  it("completes the core demo research prompt with evidence-linked findings and idempotency", async () => {
    const report = await runResearchJob({
      question:
        "Compare BTC and ETH over the last 30 days. Which performed better?",
      idempotencyKey: "test_demo_btc_eth_30d",
    });

    expect(report.status).toBe("COMPLETED");
    expect(report.scope.assets.map((a) => a.cmcId)).toEqual([1, 1027]);
    expect(report.evidence.length).toBeGreaterThan(0);
    expect(report.calculations.length).toBeGreaterThan(0);
    expect(report.findings.length).toBeGreaterThan(0);

    // Every VERIFIED finding must link to valid backend evidence IDs
    const evIds = new Set(report.evidence.map((e) => e.id));
    for (const f of report.findings) {
      if (f.classification === "VERIFIED") {
        expect(f.evidenceIds.length).toBeGreaterThan(0);
        for (const id of f.evidenceIds) {
          expect(evIds.has(id)).toBe(true);
        }
      }
    }

    // Replaying the same idempotencyKey returns the exact same researchId
    const replay = await runResearchJob({
      question:
        "Compare BTC and ETH over the last 30 days. Which performed better?",
      idempotencyKey: "test_demo_btc_eth_30d",
    });
    expect(replay.researchId).toBe(report.researchId);
  });

  it("compares BTC, ETH, and SOL over aligned windows with normalized series", async () => {
    const cmp = await compareAssetsByIds({
      cmcIds: [1, 1027, 5426],
      periodDays: 30,
    });

    expect(cmp.assets).toHaveLength(3);
    expect(cmp.metrics).toHaveLength(3);
    expect(cmp.relativePerformance).toHaveLength(2);
    expect(cmp.normalizedSeries.length).toBeGreaterThan(25);
    // Starting point is normalized to 100
    expect(cmp.normalizedSeries[0]?.values.BTC).toBe(100);
    expect(cmp.normalizedSeries[0]?.values.ETH).toBe(100);
  });

  it("routes Telegram /compare command through the shared research engine and deduplicates update_id", async () => {
    const updatePayload = {
      update_id: 99887766,
      message: {
        message_id: 1,
        date: Math.floor(Date.now() / 1000),
        text: "/compare BTC ETH",
        chat: { id: 123456, type: "private" },
        from: { id: 123456, first_name: "Tester" },
      },
    };

    const first = await handleTelegramUpdate(updatePayload);
    expect(first.duplicate).toBe(false);
    expect(first.replyText).toContain("Verity Comparison");

    const second = await handleTelegramUpdate(updatePayload);
    expect(second.duplicate).toBe(true);
    expect(second.replyText).toBe("");
  });
});
