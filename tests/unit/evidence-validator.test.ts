import { describe, expect, it } from "vitest";
import { validateFindingsAgainstEvidence } from "@/src/modules/evidence/validator";
import type {
  CalculationResult,
  EvidenceRecordDTO,
  ResearchFindingOutput,
} from "@/src/shared/types";

const SAMPLE_EVIDENCE: EvidenceRecordDTO[] = [
  {
    id: "ev_001",
    researchJobId: "rpt_test",
    source: "coinmarketcap",
    endpoint: "/v2/cryptocurrency/quotes/historical",
    assetCmcId: 1,
    requestParams: { id: 1, days: 30 },
    dataSnapshot: {},
    retrievedAt: "2026-12-05T00:00:00Z",
    sourceTimestamp: "2026-12-05T00:00:00Z",
    classification: "VERIFIED",
    validationStatus: "VALID",
    qualityNotes: null,
    dataMode: "DEMO_FIXTURE",
  },
];

const SAMPLE_CALCS: CalculationResult[] = [
  {
    id: "calc_001",
    metric: "percentage_return",
    value: "14.8500",
    unit: "%",
    formula: "((P_end - P_start) / P_start) * 100",
    inputs: { P_start: "83953", P_end: "96420.5" },
    periodStart: "2026-11-05T00:00:00Z",
    periodEnd: "2026-12-05T00:00:00Z",
    evidenceIds: ["ev_001"],
    calculationVersion: "1.0.0",
    status: "VERIFIED",
  },
  {
    id: "calc_002",
    metric: "z_score",
    value: null,
    unit: "sigma",
    formula: "(observation - mean) / std_dev",
    inputs: { sample_count: 2 },
    periodStart: "2026-11-05T00:00:00Z",
    periodEnd: "2026-12-05T00:00:00Z",
    evidenceIds: ["ev_001"],
    calculationVersion: "1.0.0",
    status: "UNAVAILABLE",
    limitation: "Insufficient observations",
  },
];

describe("evidence & numeric-claim validator", () => {
  it("preserves findings linked to valid backend evidence and calculations", () => {
    const findings: ResearchFindingOutput[] = [
      {
        id: "f_001",
        statement: "BTC returned 14.85% over the last 30 days.",
        classification: "VERIFIED",
        calculationId: "calc_001",
        evidenceIds: ["ev_001"],
      },
    ];

    const res = validateFindingsAgainstEvidence({
      findings,
      evidence: SAMPLE_EVIDENCE,
      calculations: SAMPLE_CALCS,
    });

    expect(res.rejectedCount).toBe(0);
    expect(res.validatedFindings).toHaveLength(1);
    expect(res.validatedFindings[0]?.classification).toBe("VERIFIED");
  });

  it("strips unknown evidence IDs and downgrades ungrounded VERIFIED claims", () => {
    const findings: ResearchFindingOutput[] = [
      {
        id: "f_fake",
        statement: "BTC returned 99.9% today.",
        classification: "VERIFIED",
        evidenceIds: ["ev_invented_999"],
      },
    ];

    const res = validateFindingsAgainstEvidence({
      findings,
      evidence: SAMPLE_EVIDENCE,
      calculations: SAMPLE_CALCS,
    });

    expect(res.validatedFindings[0]?.classification).toBe("UNAVAILABLE");
    expect(res.validatedFindings[0]?.evidenceIds).toEqual([]);
  });

  it("rejects disallowed wash-trading, manipulation, or guaranteed-return claims", () => {
    const findings: ResearchFindingOutput[] = [
      {
        id: "f_policy",
        statement: "Volume spike proves market manipulation and wash trading.",
        classification: "RISK_SIGNAL",
        evidenceIds: ["ev_001"],
      },
      {
        id: "f_guarantee",
        statement: "ETH has a guaranteed return of 50% next month.",
        classification: "ESTIMATED",
        evidenceIds: ["ev_001"],
      },
    ];

    const res = validateFindingsAgainstEvidence({
      findings,
      evidence: SAMPLE_EVIDENCE,
      calculations: SAMPLE_CALCS,
    });

    expect(res.rejectedCount).toBe(2);
    expect(res.validatedFindings).toHaveLength(0);
  });

  it("downgrades VERIFIED findings whose linked calculation is UNAVAILABLE", () => {
    const findings: ResearchFindingOutput[] = [
      {
        id: "f_unavail_calc",
        statement: "Z-score is valid.",
        classification: "VERIFIED",
        calculationId: "calc_002",
        evidenceIds: ["ev_001"],
      },
    ];

    const res = validateFindingsAgainstEvidence({
      findings,
      evidence: SAMPLE_EVIDENCE,
      calculations: SAMPLE_CALCS,
    });

    expect(res.validatedFindings[0]?.classification).toBe("UNAVAILABLE");
  });
});
