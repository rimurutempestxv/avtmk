import Decimal from "decimal.js";
import type { CalculationResult } from "@/src/shared/types";

export const CALCULATION_VERSION = "1.0.0";

function parseDecimal(value: string | number | null | undefined): Decimal | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  try {
    const d = new Decimal(value);
    if (!d.isFinite()) return null;
    return d;
  } catch {
    return null;
  }
}

export function calculatePercentageReturn(params: {
  startPrice: string | number | null | undefined;
  endPrice: string | number | null | undefined;
  periodStart: string;
  periodEnd: string;
  evidenceIds: string[];
  precision?: number;
}): CalculationResult {
  const precision = params.precision ?? 4;
  const formula = "((P_end - P_start) / P_start) * 100";
  const pStart = parseDecimal(params.startPrice);
  const pEnd = parseDecimal(params.endPrice);

  if (!pStart || !pEnd) {
    return {
      metric: "percentage_return",
      value: null,
      unit: "%",
      formula,
      inputs: {
        P_start: String(params.startPrice ?? "null"),
        P_end: String(params.endPrice ?? "null"),
      },
      periodStart: params.periodStart,
      periodEnd: params.periodEnd,
      evidenceIds: params.evidenceIds,
      calculationVersion: CALCULATION_VERSION,
      status: "UNAVAILABLE",
      limitation: "Missing or non-numeric start or end price observation.",
    };
  }

  if (pStart.lte(0) || pEnd.lt(0)) {
    return {
      metric: "percentage_return",
      value: null,
      unit: "%",
      formula,
      inputs: {
        P_start: pStart.toString(),
        P_end: pEnd.toString(),
      },
      periodStart: params.periodStart,
      periodEnd: params.periodEnd,
      evidenceIds: params.evidenceIds,
      calculationVersion: CALCULATION_VERSION,
      status: "UNAVAILABLE",
      limitation: "Start price must be strictly positive and end price non-negative.",
    };
  }

  const pct = pEnd.minus(pStart).div(pStart).times(100);

  return {
    metric: "percentage_return",
    value: pct.toFixed(precision),
    unit: "%",
    formula,
    inputs: {
      P_start: pStart.toString(),
      P_end: pEnd.toString(),
    },
    periodStart: params.periodStart,
    periodEnd: params.periodEnd,
    evidenceIds: params.evidenceIds,
    calculationVersion: CALCULATION_VERSION,
    status: "VERIFIED",
  };
}

export function calculateRelativePerformance(params: {
  returnA: string | number | null | undefined;
  returnB: string | number | null | undefined;
  periodStart: string;
  periodEnd: string;
  evidenceIds: string[];
  precision?: number;
}): CalculationResult {
  const precision = params.precision ?? 4;
  const formula = "Return_A - Return_B";
  const a = parseDecimal(params.returnA);
  const b = parseDecimal(params.returnB);

  if (!a || !b) {
    return {
      metric: "relative_performance",
      value: null,
      unit: "percentage_points",
      formula,
      inputs: {
        Return_A: String(params.returnA ?? "null"),
        Return_B: String(params.returnB ?? "null"),
      },
      periodStart: params.periodStart,
      periodEnd: params.periodEnd,
      evidenceIds: params.evidenceIds,
      calculationVersion: CALCULATION_VERSION,
      status: "UNAVAILABLE",
      limitation: "One or both asset return calculations are unavailable.",
    };
  }

  return {
    metric: "relative_performance",
    value: a.minus(b).toFixed(precision),
    unit: "percentage_points",
    formula,
    inputs: {
      Return_A: a.toString(),
      Return_B: b.toString(),
    },
    periodStart: params.periodStart,
    periodEnd: params.periodEnd,
    evidenceIds: params.evidenceIds,
    calculationVersion: CALCULATION_VERSION,
    status: "VERIFIED",
  };
}

export function calculateVolumeChange(params: {
  previousVolume: string | number | null | undefined;
  currentVolume: string | number | null | undefined;
  periodStart: string;
  periodEnd: string;
  evidenceIds: string[];
  precision?: number;
}): CalculationResult {
  const precision = params.precision ?? 4;
  const formula = "((V_current - V_previous) / V_previous) * 100";
  const vPrev = parseDecimal(params.previousVolume);
  const vCurr = parseDecimal(params.currentVolume);

  if (!vPrev || !vCurr) {
    return {
      metric: "volume_change",
      value: null,
      unit: "%",
      formula,
      inputs: {
        V_previous: String(params.previousVolume ?? "null"),
        V_current: String(params.currentVolume ?? "null"),
      },
      periodStart: params.periodStart,
      periodEnd: params.periodEnd,
      evidenceIds: params.evidenceIds,
      calculationVersion: CALCULATION_VERSION,
      status: "UNAVAILABLE",
      limitation: "Missing or non-numeric volume observation.",
    };
  }

  if (vPrev.lte(0) || vCurr.lt(0)) {
    return {
      metric: "volume_change",
      value: null,
      unit: "%",
      formula,
      inputs: {
        V_previous: vPrev.toString(),
        V_current: vCurr.toString(),
      },
      periodStart: params.periodStart,
      periodEnd: params.periodEnd,
      evidenceIds: params.evidenceIds,
      calculationVersion: CALCULATION_VERSION,
      status: "UNAVAILABLE",
      limitation: "Previous volume must be strictly positive to compute percentage change.",
    };
  }

  const pct = vCurr.minus(vPrev).div(vPrev).times(100);
  return {
    metric: "volume_change",
    value: pct.toFixed(precision),
    unit: "%",
    formula,
    inputs: {
      V_previous: vPrev.toString(),
      V_current: vCurr.toString(),
    },
    periodStart: params.periodStart,
    periodEnd: params.periodEnd,
    evidenceIds: params.evidenceIds,
    calculationVersion: CALCULATION_VERSION,
    status: "VERIFIED",
  };
}

export function calculateVolumeRatio(params: {
  currentVolume: string | number | null | undefined;
  historicalVolumes: Array<string | number | null | undefined>;
  periodStart: string;
  periodEnd: string;
  evidenceIds: string[];
  precision?: number;
}): CalculationResult {
  const precision = params.precision ?? 4;
  const formula = "V_current / mean(V_historical)";
  const vCurr = parseDecimal(params.currentVolume);
  const validHistory = params.historicalVolumes
    .map(parseDecimal)
    .filter((d): d is Decimal => d !== null && d.gte(0));

  if (!vCurr || vCurr.lt(0) || validHistory.length === 0) {
    return {
      metric: "volume_ratio",
      value: null,
      unit: "ratio",
      formula,
      inputs: {
        V_current: String(params.currentVolume ?? "null"),
        historical_sample_count: validHistory.length,
      },
      periodStart: params.periodStart,
      periodEnd: params.periodEnd,
      evidenceIds: params.evidenceIds,
      calculationVersion: CALCULATION_VERSION,
      status: "UNAVAILABLE",
      limitation: "Insufficient valid volume observations to compute volume ratio.",
    };
  }

  const sum = validHistory.reduce((acc, d) => acc.plus(d), new Decimal(0));
  const avg = sum.div(validHistory.length);

  if (avg.lte(0)) {
    return {
      metric: "volume_ratio",
      value: null,
      unit: "ratio",
      formula,
      inputs: {
        V_current: vCurr.toString(),
        historical_mean: avg.toString(),
        historical_sample_count: validHistory.length,
      },
      periodStart: params.periodStart,
      periodEnd: params.periodEnd,
      evidenceIds: params.evidenceIds,
      calculationVersion: CALCULATION_VERSION,
      status: "UNAVAILABLE",
      limitation: "Historical average volume is zero.",
    };
  }

  return {
    metric: "volume_ratio",
    value: vCurr.div(avg).toFixed(precision),
    unit: "ratio",
    formula,
    inputs: {
      V_current: vCurr.toString(),
      historical_mean: avg.toFixed(precision),
      historical_sample_count: validHistory.length,
    },
    periodStart: params.periodStart,
    periodEnd: params.periodEnd,
    evidenceIds: params.evidenceIds,
    calculationVersion: CALCULATION_VERSION,
    status: "VERIFIED",
  };
}

export function calculateMarketCapChange(params: {
  startMarketCap: string | number | null | undefined;
  endMarketCap: string | number | null | undefined;
  periodStart: string;
  periodEnd: string;
  evidenceIds: string[];
  precision?: number;
}): CalculationResult {
  const precision = params.precision ?? 4;
  const formula = "((MC_end - MC_start) / MC_start) * 100";
  const mcStart = parseDecimal(params.startMarketCap);
  const mcEnd = parseDecimal(params.endMarketCap);

  if (!mcStart || !mcEnd || mcStart.lte(0) || mcEnd.lt(0)) {
    return {
      metric: "market_cap_change",
      value: null,
      unit: "%",
      formula,
      inputs: {
        MC_start: String(params.startMarketCap ?? "null"),
        MC_end: String(params.endMarketCap ?? "null"),
      },
      periodStart: params.periodStart,
      periodEnd: params.periodEnd,
      evidenceIds: params.evidenceIds,
      calculationVersion: CALCULATION_VERSION,
      status: "UNAVAILABLE",
      limitation: "Comparable positive start market cap and non-negative end market cap are required.",
    };
  }

  const pct = mcEnd.minus(mcStart).div(mcStart).times(100);
  return {
    metric: "market_cap_change",
    value: pct.toFixed(precision),
    unit: "%",
    formula,
    inputs: {
      MC_start: mcStart.toString(),
      MC_end: mcEnd.toString(),
    },
    periodStart: params.periodStart,
    periodEnd: params.periodEnd,
    evidenceIds: params.evidenceIds,
    calculationVersion: CALCULATION_VERSION,
    status: "VERIFIED",
  };
}

export function calculateZScore(params: {
  observation: string | number | null | undefined;
  baseline: Array<string | number | null | undefined>;
  periodStart: string;
  periodEnd: string;
  evidenceIds: string[];
  minObservations?: number;
  precision?: number;
}): CalculationResult {
  const precision = params.precision ?? 4;
  const minObservations = params.minObservations ?? 5;
  const formula = "(observation - mean) / std_dev";
  const obs = parseDecimal(params.observation);
  const valid = params.baseline
    .map(parseDecimal)
    .filter((d): d is Decimal => d !== null);

  if (!obs || valid.length < minObservations) {
    return {
      metric: "z_score",
      value: null,
      unit: "sigma",
      formula,
      inputs: {
        observation: String(params.observation ?? "null"),
        sample_count: valid.length,
        min_required: minObservations,
      },
      periodStart: params.periodStart,
      periodEnd: params.periodEnd,
      evidenceIds: params.evidenceIds,
      calculationVersion: CALCULATION_VERSION,
      status: "UNAVAILABLE",
      limitation: `At least ${minObservations} valid observations are required to compute a z-score.`,
    };
  }

  const n = new Decimal(valid.length);
  const mean = valid
    .reduce((acc, d) => acc.plus(d), new Decimal(0))
    .div(n);

  const variance = valid
    .reduce((acc, d) => acc.plus(d.minus(mean).pow(2)), new Decimal(0))
    .div(n);
  const stdDev = variance.sqrt();

  if (stdDev.eq(0)) {
    return {
      metric: "z_score",
      value: null,
      unit: "sigma",
      formula,
      inputs: {
        observation: obs.toString(),
        mean: mean.toFixed(precision),
        std_dev: "0",
        sample_count: valid.length,
      },
      periodStart: params.periodStart,
      periodEnd: params.periodEnd,
      evidenceIds: params.evidenceIds,
      calculationVersion: CALCULATION_VERSION,
      status: "UNAVAILABLE",
      limitation: "Standard deviation is zero; z-score is undefined.",
    };
  }

  const z = obs.minus(mean).div(stdDev);
  return {
    metric: "z_score",
    value: z.toFixed(precision),
    unit: "sigma",
    formula,
    inputs: {
      observation: obs.toString(),
      mean: mean.toFixed(precision),
      std_dev: stdDev.toFixed(precision),
      sample_count: valid.length,
    },
    periodStart: params.periodStart,
    periodEnd: params.periodEnd,
    evidenceIds: params.evidenceIds,
    calculationVersion: CALCULATION_VERSION,
    status: "VERIFIED",
  };
}
