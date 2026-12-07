import Decimal from "decimal.js";
import {
  fetchCmcGlobalMetrics,
  fetchCmcMarketListings,
  type CmcCallContext,
  type CmcCallMeta,
} from "@/src/integrations/cmc/client";
import { appCache } from "@/src/shared/cache";
import type {
  AssetQuote,
  DataMode,
  GlobalMarketSnapshot,
} from "@/src/shared/types";

export type SectorRegime =
  | "BROAD_STRENGTH"
  | "NARROW_LEADER"
  | "ACCUMULATING"
  | "ROTATING"
  | "WEAKENING";

export interface VeraSectorScore {
  id: string;
  name: string;
  narrativeTag: string;
  assetCount: number;
  totalMarketCapUsd: string;
  totalVolume24hUsd: string;
  compositeScore: number; // 0-100
  regime: SectorRegime;
  regimeExplanation: string;
  /** All 7 deterministic dimensions */
  factors: {
    mcMovementScore: number;
    volumeExpansionScore: number;
    vsBtcScore: number;
    outperformerScore: number;
    momentumScore: number;
    breadthScore: number;
    persistenceScore: number;
  };
  metrics: {
    aggregateMcChange24hPct: number;
    aggregateMcChange7dPct: number;
    avgVolumeChange24hPct: number;
    volumeToMcRatioPct: number;
    relativeVsBtc24hPp: number;
    relativeVsBtc7dPp: number;
    breadth24hPct: number;
    breadth7dPct: number;
    outperformerCount: number;
    persistencePct: number;
  };
  leader: {
    cmcId: number;
    symbol: string;
    name: string;
    percentChange24h: number;
  } | null;
  constituents: Array<{
    cmcId: number;
    symbol: string;
    name: string;
    priceUsd: string | null;
    marketCapUsd: string | null;
    volume24hUsd: string | null;
    volumeChange24h: number | null;
    percentChange24h: number | null;
    percentChange7d: number | null;
    vsSector24hPp: number;
    vsBtc24hPp: number;
  }>;
}

export interface VeraAssetSignal {
  cmcId: number;
  symbol: string;
  name: string;
  sectorId: string;
  sectorName: string;
  rank: number | null;
  priceUsd: string | null;
  marketCapUsd: string | null;
  volume24hUsd: string | null;
  volumeChange24h: number | null;
  volumeToMcPct: number;
  volumeTurnoverZScore: number;
  percentChange1h: number | null;
  percentChange24h: number | null;
  percentChange7d: number | null;
  percentChange30d: number | null;
  vsBtc24hPp: number;
  vsSector24hPp: number;
  evidenceScore: number; // 0-100
  signalType:
    | "ACCUMULATION"
    | "SECTOR_OUTPERFORMER"
    | "ABNORMAL_MC_VOL"
    | "WEAKENING"
    | "TOP_OPPORTUNITY";
  headline: string;
  whyAttractingAttention: string;
  supportingMetrics: string[];
  caveat: string;
}

export interface VeraIntelligenceSnapshot {
  engineName: "VERA";
  engineFullName: "Verity Engine for Regime & Anomaly Analytics";
  personaSummary: string;
  generatedAt: string;
  dataMode: DataMode;
  universeCount: number;
  btcBenchmark: {
    priceUsd: string | null;
    percentChange24h: number;
    percentChange7d: number;
    percentChange30d: number;
    dominancePct: number | null;
  };
  marketRegime: {
    label: string;
    breadth24hPct: number;
    broadStrengthSectors: number;
    narrowPumpSectors: number;
    weakeningSectors: number;
    summary: string;
  };
  sectors: VeraSectorScore[];
  accumulationSignals: VeraAssetSignal[];
  sectorOutperformers: VeraAssetSignal[];
  abnormalMcVol: VeraAssetSignal[];
  weakeningSignals: VeraAssetSignal[];
  topOpportunities: VeraAssetSignal[];
  methodology: string;
  limitations: string[];
  meta: {
    global: CmcCallMeta;
    listings: CmcCallMeta;
  };
}

const STABLECOINS = new Set([
  "USDT",
  "USDC",
  "DAI",
  "USDE",
  "FDUSD",
  "PYUSD",
  "TUSD",
  "USDD",
  "USDS",
  "BUSD",
  "RLUSD",
  "USD1",
  "USDG",
  "FRAX",
  "CRVUSD",
  "GUSD",
  "USDP",
  "EURC",
  "PAXG",
  "XAUT",
]);

interface SectorDefinition {
  id: string;
  name: string;
  narrativeTag: string;
  tagPatterns: string[];
  symbols: Set<string>;
}

const SECTOR_DEFINITIONS: SectorDefinition[] = [
  {
    id: "defi-perps",
    name: "DeFi & Perps",
    narrativeTag: "On-chain Liquidity & Derivatives",
    tagPatterns: [
      "defi",
      "derivatives",
      "decentralized-exchange",
      "lending-borrowing",
      "liquid-staking",
      "yield-farming",
      "amm",
    ],
    symbols: new Set([
      "HYPE",
      "UNI",
      "AAVE",
      "MKR",
      "SKY",
      "LDO",
      "JUP",
      "RAY",
      "ENA",
      "PENDLE",
      "MORPHO",
      "CRV",
      "COMP",
      "SNX",
      "DYDX",
      "GMX",
      "CAKE",
      "AERO",
      "RUNE",
      "SUSHI",
      "1INCH",
      "ETHFI",
      "JTO",
      "KMNO",
    ]),
  },
  {
    id: "ai-depin",
    name: "AI & DePIN",
    narrativeTag: "Decentralized Compute & AI Agents",
    tagPatterns: [
      "ai-big-data",
      "generative-ai",
      "depin",
      "distributed-computing",
      "storage",
      "ai-agents",
    ],
    symbols: new Set([
      "TAO",
      "FET",
      "ASI",
      "RENDER",
      "RNDR",
      "FIL",
      "ICP",
      "GRT",
      "VIRTUAL",
      "AKT",
      "AR",
      "THETA",
      "WLD",
      "TRAC",
      "ATH",
      "HNT",
      "IO",
      "AIOZ",
      "GRASS",
    ]),
  },
  {
    id: "layer-2",
    name: "Layer 2 & Modular",
    narrativeTag: "Rollups, ZK & Data Availability",
    tagPatterns: [
      "layer-2",
      "optimistic-rollups",
      "modular-blockchain",
      "scaling",
      "zk",
    ],
    symbols: new Set([
      "ARB",
      "OP",
      "POL",
      "MATIC",
      "MNT",
      "STRK",
      "IMX",
      "STX",
      "METIS",
      "ZK",
      "TIA",
      "MOVE",
      "BLAST",
      "SCR",
      "MANTA",
    ]),
  },
  {
    id: "rwa-oracles",
    name: "RWA & Oracles",
    narrativeTag: "Tokenized Assets & Data Feeds",
    tagPatterns: [
      "real-world-assets",
      "rwa",
      "oracles",
      "interoperability",
      "enterprise-solutions",
    ],
    symbols: new Set([
      "LINK",
      "ONDO",
      "OM",
      "VET",
      "XDC",
      "PYTH",
      "QNT",
      "SYRUP",
      "CFG",
      "PLUME",
      "ALGO",
      "HBAR",
    ]),
  },
  {
    id: "memes",
    name: "Memes & Culture",
    narrativeTag: "High-Beta Retail Momentum",
    tagPatterns: ["memes", "dog-themed", "cat-themed", "frog-themed"],
    symbols: new Set([
      "DOGE",
      "SHIB",
      "PEPE",
      "WIF",
      "BONK",
      "FLOKI",
      "PENGU",
      "TRUMP",
      "FARTCOIN",
      "SPX",
      "BRETT",
      "POPCAT",
      "MOG",
      "TURBO",
      "NEIRO",
      "PNUT",
      "MEW",
    ]),
  },
  {
    id: "privacy",
    name: "Privacy & Sovereign",
    narrativeTag: "Zero-Knowledge & Private Money",
    tagPatterns: ["privacy"],
    symbols: new Set(["XMR", "ZEC", "DASH", "ROSE", "SCRT", "MINA", "DCR"]),
  },
  {
    id: "payments-cex",
    name: "Payments & Exchanges",
    narrativeTag: "Settlement Rails & Exchange Utility",
    tagPatterns: [
      "centralized-exchange",
      "payments",
      "medium-of-exchange",
      "discount-token",
    ],
    symbols: new Set([
      "XRP",
      "BNB",
      "LTC",
      "BCH",
      "XLM",
      "BSV",
      "OKB",
      "BGB",
      "CRO",
      "KCS",
      "LEO",
      "GT",
      "NEXO",
      "HTX",
    ]),
  },
  {
    id: "layer-1",
    name: "Layer 1 Chains",
    narrativeTag: "Base Settlement & Smart Contracts",
    tagPatterns: ["layer-1", "smart-contracts", "pos", "pow"],
    symbols: new Set([
      "BTC",
      "ETH",
      "SOL",
      "ADA",
      "AVAX",
      "SUI",
      "TON",
      "TRX",
      "NEAR",
      "DOT",
      "KAS",
      "APT",
      "SEI",
      "ATOM",
      "ETC",
      "FTM",
      "S",
      "INJ",
      "EGLD",
      "FLR",
      "XTZ",
      "FLOW",
      "EOS",
      "A",
      "CFX",
      "KAVA",
      "BERA",
      "IP",
    ]),
  },
];

function classifySector(asset: AssetQuote): SectorDefinition {
  const sym = asset.symbol.toUpperCase();
  // 1. Canonical symbol match first (highest precision)
  for (const def of SECTOR_DEFINITIONS) {
    if (def.symbols.has(sym)) {
      return def;
    }
  }
  // 2. CoinMarketCap tag match
  const tags = (asset.tags ?? []).map((t) => t.toLowerCase());
  for (const def of SECTOR_DEFINITIONS) {
    if (
      def.tagPatterns.some((pattern) =>
        tags.some((t) => t.includes(pattern))
      )
    ) {
      return def;
    }
  }
  // 3. Default to Layer 1 / General Infrastructure if unlabeled
  return SECTOR_DEFINITIONS[SECTOR_DEFINITIONS.length - 1]!;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round2(v: number): number {
  return Number(new Decimal(v).toDecimalPlaces(2).toString());
}

function round1(v: number): number {
  return Number(new Decimal(v).toDecimalPlaces(1).toString());
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid]!;
  return (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * Pure deterministic VERA intelligence computation using decimal.js.
 * Separates broad sector capital rotation from narrow single-coin pumps.
 */
export function computeVeraIntelligenceFromQuotes(params: {
  listings: AssetQuote[];
  global: GlobalMarketSnapshot;
  meta: { global: CmcCallMeta; listings: CmcCallMeta };
}): VeraIntelligenceSnapshot {
  const generatedAt = new Date().toISOString();
  const universe = params.listings.filter(
    (a) => !STABLECOINS.has(a.symbol.toUpperCase())
  );

  const btc = universe.find((a) => a.cmcId === 1 || a.symbol === "BTC");
  const btc24h = btc?.percentChange24h ?? 0;
  const btc7d = btc?.percentChange7d ?? 0;
  const btc30d = btc?.percentChange30d ?? 0;

  // Compute cross-sectional volume/marketCap turnover stats across the whole universe
  const turnovers = universe.map((a) => {
    const mc = Number(a.marketCapUsd ?? 0);
    const vol = Number(a.volume24hUsd ?? 0);
    return mc > 0 ? (vol / mc) * 100 : 0;
  });

  const meanTurnover =
    turnovers.length > 0
      ? turnovers.reduce((acc, v) => acc + v, 0) / turnovers.length
      : 0;
  const varianceTurnover =
    turnovers.length > 1
      ? turnovers.reduce((acc, v) => acc + (v - meanTurnover) ** 2, 0) /
        turnovers.length
      : 1;
  const stdTurnover = Math.max(Math.sqrt(varianceTurnover), 0.5);

  const assetTurnoverZ = new Map<number, { turnoverPct: number; z: number }>();
  universe.forEach((a, i) => {
    const t = turnovers[i] ?? 0;
    const z = (t - meanTurnover) / stdTurnover;
    assetTurnoverZ.set(a.cmcId, { turnoverPct: round2(t), z: round2(z) });
  });

  // Group assets into canonical sectors
  const sectorBuckets = new Map<
    string,
    { def: SectorDefinition; assets: AssetQuote[] }
  >();
  for (const asset of universe) {
    const def = classifySector(asset);
    const bucket = sectorBuckets.get(def.id) ?? { def, assets: [] };
    bucket.assets.push(asset);
    sectorBuckets.set(def.id, bucket);
  }

  const sectorByAssetId = new Map<
    number,
    { sectorId: string; sectorName: string; sectorMedian24h: number; regime: SectorRegime; sectorScore: number }
  >();

  // Score each sector across all 7 dynamic dimensions
  const sectors: VeraSectorScore[] = [];

  for (const { def, assets } of sectorBuckets.values()) {
    if (assets.length === 0) continue;

    let totalMcDec = new Decimal(0);
    let totalVolDec = new Decimal(0);
    let weighted24hDec = new Decimal(0);
    let weighted7dDec = new Decimal(0);

    for (const a of assets) {
      const mc = new Decimal(a.marketCapUsd ?? "0");
      const vol = new Decimal(a.volume24hUsd ?? "0");
      totalMcDec = totalMcDec.plus(mc);
      totalVolDec = totalVolDec.plus(vol);
      weighted24hDec = weighted24hDec.plus(mc.times(a.percentChange24h ?? 0));
      weighted7dDec = weighted7dDec.plus(mc.times(a.percentChange7d ?? 0));
    }

    const aggMc24h = totalMcDec.gt(0)
      ? weighted24hDec.div(totalMcDec).toNumber()
      : 0;
    const aggMc7d = totalMcDec.gt(0)
      ? weighted7dDec.div(totalMcDec).toNumber()
      : 0;
    const volToMcPct = totalMcDec.gt(0)
      ? totalVolDec.div(totalMcDec).times(100).toNumber()
      : 0;

    const changes24h = assets.map((a) => a.percentChange24h ?? 0);
    const changes7d = assets.map((a) => a.percentChange7d ?? 0);
    const sectorMedian24h = median(changes24h);
    const sectorMedian7d = median(changes7d);

    const volChanges = assets
      .map((a) => a.volumeChange24h)
      .filter((v): v is number => v !== null && v !== undefined && Number.isFinite(v));
    const avgVolChange =
      volChanges.length > 0
        ? volChanges.reduce((s, v) => s + v, 0) / volChanges.length
        : (volToMcPct - 6) * 4; // Fallback proxy if volumeChange24h missing

    // 1. Aggregate Market-Cap Movement (0-100)
    const mcBlended = aggMc24h * 0.65 + aggMc7d * 0.35;
    const mcMovementScore = round1(clamp(50 + mcBlended * 4.5, 0, 100));

    // 2. Trading-Volume Expansion (0-100)
    const volExpRaw = avgVolChange * 0.75 + (volToMcPct - 5) * 2.8;
    const volumeExpansionScore = round1(clamp(50 + volExpRaw * 0.9, 0, 100));

    // 3. Relative Performance vs BTC (0-100)
    const relVsBtc24h = sectorMedian24h - btc24h;
    const relVsBtc7d = sectorMedian7d - btc7d;
    const vsBtcScore = round1(
      clamp(50 + (relVsBtc24h * 0.65 + relVsBtc7d * 0.35) * 5.2, 0, 100)
    );

    // 4. Assets Outperforming Their Own Sector & BTC (0-100)
    const outperformers = assets.filter(
      (a) =>
        (a.percentChange24h ?? 0) > sectorMedian24h &&
        (a.percentChange24h ?? 0) > btc24h
    );
    const outperformerRatio = (outperformers.length / assets.length) * 100;
    const outperformerScore = round1(clamp(outperformerRatio * 1.45, 0, 100));

    // 5. Multi-Timeframe Price Momentum (1h, 24h, 7d, 30d alignment)
    const tfAlignedScores = assets.map((a) => {
      let pts = 0;
      if ((a.percentChange1h ?? 0) > 0) pts += 20;
      if ((a.percentChange24h ?? 0) > 0) pts += 30;
      if ((a.percentChange7d ?? 0) > 0) pts += 30;
      if ((a.percentChange30d ?? 0) > 0) pts += 20;
      return pts;
    });
    const momentumScore = round1(
      tfAlignedScores.reduce((s, v) => s + v, 0) / tfAlignedScores.length
    );

    // 6. Market Breadth (% positive over 24h & 7d)
    const pos24hCount = assets.filter((a) => (a.percentChange24h ?? 0) > 0).length;
    const pos7dCount = assets.filter((a) => (a.percentChange7d ?? 0) > 0).length;
    const breadth24hPct = (pos24hCount / assets.length) * 100;
    const breadth7dPct = (pos7dCount / assets.length) * 100;
    const breadthScore = round1(breadth24hPct * 0.65 + breadth7dPct * 0.35);

    // 7. Activity Persistence (consistent positive trend across 24h + 7d + 30d)
    const persistentCount = assets.filter(
      (a) =>
        (a.percentChange24h ?? 0) > 0 &&
        (a.percentChange7d ?? 0) > 0 &&
        ((a.percentChange30d ?? 0) > 0 || (a.volumeChange24h ?? 0) > 15)
    ).length;
    const persistencePct = (persistentCount / assets.length) * 100;
    const persistenceScore = round1(clamp(persistencePct * 1.15, 0, 100));

    // Deterministic weighted composite score using decimal.js
    const compositeScore = Number(
      new Decimal(mcMovementScore)
        .times("0.18")
        .plus(new Decimal(volumeExpansionScore).times("0.18"))
        .plus(new Decimal(vsBtcScore).times("0.16"))
        .plus(new Decimal(outperformerScore).times("0.12"))
        .plus(new Decimal(momentumScore).times("0.14"))
        .plus(new Decimal(breadthScore).times("0.12"))
        .plus(new Decimal(persistenceScore).times("0.10"))
        .toDecimalPlaces(1)
        .toString()
    );

    const sortedAssets = [...assets].sort(
      (a, b) => (b.percentChange24h ?? -999) - (a.percentChange24h ?? -999)
    );
    const leaderRaw = sortedAssets[0] ?? null;
    const leader24h = leaderRaw?.percentChange24h ?? 0;

    // Distinguish Broad Strength vs Single-Coin Pump vs Quiet Accumulation vs Weakening
    let regime: SectorRegime = "ROTATING";
    let regimeExplanation = "";

    if (
      assets.length >= 2 &&
      leader24h >= 8 &&
      breadth24hPct < 45 &&
      leader24h - sectorMedian24h >= 7
    ) {
      regime = "NARROW_LEADER";
      regimeExplanation = `Single-asset dispersion: ${leaderRaw?.symbol} (${round2(leader24h)}%) is carrying headline return while only ${round1(breadth24hPct)}% of ${def.name} trades positive.`;
    } else if (breadth24hPct >= 60 && compositeScore >= 56) {
      regime = "BROAD_STRENGTH";
      regimeExplanation = `Broad-based capital inflow: ${pos24hCount} of ${assets.length} ${def.name} assets (${round1(breadth24hPct)}% breadth) are advancing with ${round1(avgVolChange)}% average volume expansion.`;
    } else if (
      volumeExpansionScore >= 60 &&
      Math.abs(sectorMedian24h) <= 3.5 &&
      breadth24hPct >= 35
    ) {
      regime = "ACCUMULATING";
      regimeExplanation = `Elevated volume expansion (${round1(avgVolChange)}%) across ${def.name} while median 24h price change stays compressed (${round2(sectorMedian24h)}%) — accumulation-like footprint.`;
    } else if (breadth24hPct <= 35 && compositeScore < 46) {
      regime = "WEAKENING";
      regimeExplanation = `Broadening weakness: only ${pos24hCount} of ${assets.length} assets positive (${round1(breadth24hPct)}% breadth) and lagging BTC by ${round2(relVsBtc24h)} pp.`;
    } else {
      regime = "ROTATING";
      regimeExplanation = `Selective rotation inside ${def.name}: ${round1(breadth24hPct)}% 24h breadth and ${round2(relVsBtc24h)} pp median spread vs BTC.`;
    }

    const sectorObj: VeraSectorScore = {
      id: def.id,
      name: def.name,
      narrativeTag: def.narrativeTag,
      assetCount: assets.length,
      totalMarketCapUsd: totalMcDec.toFixed(2),
      totalVolume24hUsd: totalVolDec.toFixed(2),
      compositeScore,
      regime,
      regimeExplanation,
      factors: {
        mcMovementScore,
        volumeExpansionScore,
        vsBtcScore,
        outperformerScore,
        momentumScore,
        breadthScore,
        persistenceScore,
      },
      metrics: {
        aggregateMcChange24hPct: round2(aggMc24h),
        aggregateMcChange7dPct: round2(aggMc7d),
        avgVolumeChange24hPct: round2(avgVolChange),
        volumeToMcRatioPct: round2(volToMcPct),
        relativeVsBtc24hPp: round2(relVsBtc24h),
        relativeVsBtc7dPp: round2(relVsBtc7d),
        breadth24hPct: round1(breadth24hPct),
        breadth7dPct: round1(breadth7dPct),
        outperformerCount: outperformers.length,
        persistencePct: round1(persistencePct),
      },
      leader: leaderRaw
        ? {
            cmcId: leaderRaw.cmcId,
            symbol: leaderRaw.symbol,
            name: leaderRaw.name,
            percentChange24h: round2(leader24h),
          }
        : null,
      constituents: sortedAssets.slice(0, 8).map((a) => ({
        cmcId: a.cmcId,
        symbol: a.symbol,
        name: a.name,
        priceUsd: a.priceUsd,
        marketCapUsd: a.marketCapUsd,
        volume24hUsd: a.volume24hUsd,
        volumeChange24h: a.volumeChange24h ?? null,
        percentChange24h: a.percentChange24h,
        percentChange7d: a.percentChange7d,
        vsSector24hPp: round2((a.percentChange24h ?? 0) - sectorMedian24h),
        vsBtc24hPp: round2((a.percentChange24h ?? 0) - btc24h),
      })),
    };

    sectors.push(sectorObj);
    for (const a of assets) {
      sectorByAssetId.set(a.cmcId, {
        sectorId: def.id,
        sectorName: def.name,
        sectorMedian24h,
        regime,
        sectorScore: compositeScore,
      });
    }
  }

  sectors.sort((a, b) => b.compositeScore - a.compositeScore);

  const buildBaseSignal = (
    a: AssetQuote,
    signalType: VeraAssetSignal["signalType"],
    evidenceScore: number,
    headline: string,
    whyAttractingAttention: string,
    supportingMetrics: string[],
    caveat: string
  ): VeraAssetSignal => {
    const sec = sectorByAssetId.get(a.cmcId) ?? {
      sectorId: "layer-1",
      sectorName: "Layer 1 Chains",
      sectorMedian24h: 0,
      regime: "ROTATING" as SectorRegime,
      sectorScore: 50,
    };
    const tz = assetTurnoverZ.get(a.cmcId) ?? { turnoverPct: 0, z: 0 };
    return {
      cmcId: a.cmcId,
      symbol: a.symbol,
      name: a.name,
      sectorId: sec.sectorId,
      sectorName: sec.sectorName,
      rank: a.rank ?? null,
      priceUsd: a.priceUsd,
      marketCapUsd: a.marketCapUsd,
      volume24hUsd: a.volume24hUsd,
      volumeChange24h: a.volumeChange24h ?? null,
      volumeToMcPct: tz.turnoverPct,
      volumeTurnoverZScore: tz.z,
      percentChange1h: a.percentChange1h,
      percentChange24h: a.percentChange24h,
      percentChange7d: a.percentChange7d,
      percentChange30d: a.percentChange30d ?? null,
      vsBtc24hPp: round2((a.percentChange24h ?? 0) - btc24h),
      vsSector24hPp: round2((a.percentChange24h ?? 0) - sec.sectorMedian24h),
      evidenceScore: round1(clamp(evidenceScore, 0, 100)),
      signalType,
      headline,
      whyAttractingAttention,
      supportingMetrics,
      caveat,
    };
  };

  // 1. Unusual Accumulation-Like Market Behaviour & Rising Volume Without Significant Price Appreciation
  const accumulationSignals: VeraAssetSignal[] = universe
    .map((a) => {
      const p24 = a.percentChange24h ?? 0;
      const vChg = a.volumeChange24h ?? 0;
      const tz = assetTurnoverZ.get(a.cmcId) ?? { turnoverPct: 0, z: 0 };
      const compressedPrice = p24 >= -3.0 && p24 <= 5.5;
      const volumeSurge = vChg >= 18 || tz.turnoverPct >= 9.5;
      if (!compressedPrice || !volumeSurge) return null;

      const score =
        45 +
        Math.min(30, Math.max(0, vChg) * 0.45) +
        Math.min(18, tz.turnoverPct * 1.1) +
        (p24 >= 0 ? 7 : 2);

      return buildBaseSignal(
        a,
        "ACCUMULATION",
        score,
        `${a.symbol} volume expanded ${vChg >= 0 ? "+" : ""}${round1(vChg)}% while 24h price held at ${round2(p24)}%`,
        `Observed trading volume rose sharply relative to a muted ${round2(p24)}% price move, producing ${tz.turnoverPct}% 24h volume-to-market-cap turnover — characteristic of quiet accumulation-like absorption without runaway price breakout.`,
        [
          `Vol 24h Δ: ${vChg >= 0 ? "+" : ""}${round1(vChg)}%`,
          `Vol/MC turnover: ${tz.turnoverPct}% (${tz.z}σ)`,
          `24h price: ${p24 >= 0 ? "+" : ""}${round2(p24)}%`,
        ],
        "Volume expansion alongside flat price indicates elevated two-way order flow; it does not guarantee upward breakout or prove institutional buying."
      );
    })
    .filter((s): s is VeraAssetSignal => Boolean(s))
    .sort((a, b) => b.evidenceScore - a.evidenceScore)
    .slice(0, 6);

  // 2. Sector Outperformers (beating both their sector median and BTC)
  const sectorOutperformers: VeraAssetSignal[] = universe
    .map((a) => {
      const sec = sectorByAssetId.get(a.cmcId);
      if (!sec) return null;
      const p24 = a.percentChange24h ?? 0;
      const vsSector = p24 - sec.sectorMedian24h;
      const vsBtc = p24 - btc24h;
      if (vsSector < 1.5 || vsBtc < 0.5) return null;

      const vChg = a.volumeChange24h ?? 0;
      const score =
        48 +
        Math.min(26, vsSector * 2.2) +
        Math.min(16, vsBtc * 1.5) +
        (vChg > 0 ? Math.min(10, vChg * 0.2) : 0);

      return buildBaseSignal(
        a,
        "SECTOR_OUTPERFORMER",
        score,
        `${a.symbol} outperforms ${sec.sectorName} by +${round2(vsSector)} pp`,
        `${a.name} is leading ${sec.sectorName} with a +${round2(vsSector)} pp spread above sector median and +${round2(vsBtc)} pp relative strength versus BTC (${sec.regime === "BROAD_STRENGTH" ? "backed by broad sector strength" : "standing out against a mixed sector"}).`,
        [
          `vs Sector: +${round2(vsSector)} pp`,
          `vs BTC: +${round2(vsBtc)} pp`,
          `Sector regime: ${sec.regime.replace("_", " ")}`,
        ],
        "Relative outperformance measures trailing 24h return spreads and may mean-revert quickly if sector breadth narrows."
      );
    })
    .filter((s): s is VeraAssetSignal => Boolean(s))
    .sort((a, b) => b.vsSector24hPp - a.vsSector24hPp)
    .slice(0, 6);

  // 3. Abnormal Market-Cap & Volume Divergences (cross-sectional statistical z-score)
  const abnormalMcVol: VeraAssetSignal[] = universe
    .map((a) => {
      const tz = assetTurnoverZ.get(a.cmcId) ?? { turnoverPct: 0, z: 0 };
      const vChg = a.volumeChange24h ?? 0;
      if (tz.z < 1.2 && Math.abs(vChg) < 45) return null;

      const score =
        50 +
        Math.min(30, Math.max(0, tz.z) * 11) +
        Math.min(20, Math.abs(vChg) * 0.25);

      return buildBaseSignal(
        a,
        "ABNORMAL_MC_VOL",
        score,
        `${a.symbol} abnormal liquidity turnover (${tz.turnoverPct}% of MC, ${tz.z}σ)`,
        `24h trading volume represents ${tz.turnoverPct}% of ${a.symbol}'s market cap (${tz.z}σ above the top-100 mean of ${round2(meanTurnover)}%), with ${vChg >= 0 ? "+" : ""}${round1(vChg)}% 24h volume change.`,
        [
          `Turnover z-score: ${tz.z}σ`,
          `Vol/MC: ${tz.turnoverPct}%`,
          `Vol 24h Δ: ${vChg >= 0 ? "+" : ""}${round1(vChg)}%`,
        ],
        "Statistical z-scores flag unusual cross-sectional liquidity intensity relative to top-100 peers, not verified causes."
      );
    })
    .filter((s): s is VeraAssetSignal => Boolean(s))
    .sort((a, b) => b.volumeTurnoverZScore - a.volumeTurnoverZScore)
    .slice(0, 6);

  // 4. Weakening Market Conditions
  const weakeningSignals: VeraAssetSignal[] = universe
    .map((a) => {
      const p24 = a.percentChange24h ?? 0;
      const p7d = a.percentChange7d ?? 0;
      const vsBtc = p24 - btc24h;
      if (p24 >= -1.0 && p7d >= -2.5) return null;

      const score =
        45 +
        Math.min(30, Math.abs(Math.min(0, p24)) * 3.0) +
        Math.min(25, Math.abs(Math.min(0, p7d)) * 1.6);

      return buildBaseSignal(
        a,
        "WEAKENING",
        score,
        `${a.symbol} weakening across windows (24h ${round2(p24)}%, 7d ${round2(p7d)}%)`,
        `${a.name} is trailing BTC by ${round2(vsBtc)} pp over 24h with negative momentum extending across the 7-day window (${round2(p7d)}%), signaling deteriorating near-term market demand.`,
        [
          `24h: ${round2(p24)}%`,
          `7d: ${round2(p7d)}%`,
          `vs BTC: ${round2(vsBtc)} pp`,
        ],
        "Drawdowns reflect observed market pricing only and do not predict whether support or further decline follows."
      );
    })
    .filter((s): s is VeraAssetSignal => Boolean(s))
    .sort((a, b) => b.evidenceScore - a.evidenceScore)
    .slice(0, 6);

  // 5. Highest-Evidence Opportunities (multi-factor convergence: sector strength + vs-BTC + persistence + volume)
  const topOpportunities: VeraAssetSignal[] = universe
    .map((a) => {
      const sec = sectorByAssetId.get(a.cmcId);
      if (!sec) return null;
      const p24 = a.percentChange24h ?? 0;
      const p7d = a.percentChange7d ?? 0;
      const p30d = a.percentChange30d ?? 0;
      const vChg = a.volumeChange24h ?? 0;
      const tz = assetTurnoverZ.get(a.cmcId) ?? { turnoverPct: 0, z: 0 };

      let score = 0;
      const reasons: string[] = [];

      // Sector tailwind (25 pts)
      if (sec.regime === "BROAD_STRENGTH") {
        score += 25;
        reasons.push(`broad-based strength in ${sec.sectorName} (score ${sec.sectorScore})`);
      } else if (sec.regime === "ACCUMULATING") {
        score += 22;
        reasons.push(`accumulation regime in ${sec.sectorName}`);
      } else {
        score += sec.sectorScore * 0.22;
      }

      // Relative vs BTC (25 pts)
      const vsBtc = p24 - btc24h;
      if (vsBtc > 0) {
        score += Math.min(25, 10 + vsBtc * 2.2);
        reasons.push(`outperforming BTC by +${round2(vsBtc)} pp`);
      }

      // Multi-timeframe persistence (25 pts)
      const tfPos = [p24 > 0, p7d > 0, p30d > 0].filter(Boolean).length;
      score += tfPos * 8.3;
      if (tfPos >= 2) {
        reasons.push(`aligned positive momentum across ${tfPos}/3 timeframes`);
      }

      // Volume confirmation (25 pts)
      if (vChg > 10 || tz.turnoverPct > 7) {
        score += Math.min(25, 10 + Math.max(0, vChg) * 0.25 + tz.turnoverPct * 0.6);
        reasons.push(
          `volume confirmed (${vChg >= 0 ? "+" : ""}${round1(vChg)}% 24h Δ, ${tz.turnoverPct}% MC turnover)`
        );
      }

      if (score < 54) return null;

      return buildBaseSignal(
        a,
        "TOP_OPPORTUNITY",
        score,
        `${a.symbol} multi-factor convergence (${round1(score)}/100 evidence score)`,
        reasons.length > 0
          ? `VERA flagged ${a.name} due to ${reasons.join(", ")}.`
          : `Supported by multi-timeframe momentum and ${sec.sectorName} sector alignment.`,
        [
          `Evidence score: ${round1(clamp(score, 0, 100))}/100`,
          `Sector: ${sec.sectorName} (${sec.sectorScore})`,
          `24h ${p24 >= 0 ? "+" : ""}${round2(p24)}% · 7d ${p7d >= 0 ? "+" : ""}${round2(p7d)}%`,
        ],
        "Evidence score aggregates observed CoinMarketCap market structure metrics; it is analytical research, not financial advice."
      );
    })
    .filter((s): s is VeraAssetSignal => Boolean(s))
    .sort((a, b) => b.evidenceScore - a.evidenceScore)
    .slice(0, 6);

  // Market-wide regime summary
  const universePos24h = universe.filter((a) => (a.percentChange24h ?? 0) > 0).length;
  const marketBreadth24h =
    universe.length > 0 ? round1((universePos24h / universe.length) * 100) : 0;
  const broadStrengthSectors = sectors.filter(
    (s) => s.regime === "BROAD_STRENGTH"
  ).length;
  const narrowPumpSectors = sectors.filter(
    (s) => s.regime === "NARROW_LEADER"
  ).length;
  const weakeningSectors = sectors.filter(
    (s) => s.regime === "WEAKENING"
  ).length;

  const topSector = sectors[0];
  let marketLabel = "Selective Sector Rotation";
  if (marketBreadth24h >= 65 && broadStrengthSectors >= 3) {
    marketLabel = "Broad Risk-On Expansion";
  } else if (marketBreadth24h <= 35 && weakeningSectors >= 3) {
    marketLabel = "Defensive / Risk-Off Contraction";
  } else if (narrowPumpSectors >= 2) {
    marketLabel = "Narrow Dispersion (Isolated Pumps)";
  }

  const marketSummary = topSector
    ? `${marketBreadth24h}% of top-${universe.length} non-stablecoin assets are positive over 24h (BTC ${btc24h >= 0 ? "+" : ""}${round2(btc24h)}%). Capital rotation currently favors ${topSector.name} (VERA score ${topSector.compositeScore}/100, ${topSector.metrics.breadth24hPct}% breadth).`
    : `Monitoring ${universe.length} liquid CoinMarketCap assets across ${sectors.length} sectors.`;

  return {
    engineName: "VERA",
    engineFullName: "Verity Engine for Regime & Anomaly Analytics",
    personaSummary:
      "VERA continuously monitors top-100 CoinMarketCap market structure, scores sector capital rotation across 7 deterministic factors, distinguishes broad sector strength from isolated coin pumps, and flags quiet accumulation or weakening regimes.",
    generatedAt,
    dataMode: params.meta.listings.dataMode,
    universeCount: universe.length,
    btcBenchmark: {
      priceUsd: btc?.priceUsd ?? null,
      percentChange24h: round2(btc24h),
      percentChange7d: round2(btc7d),
      percentChange30d: round2(btc30d),
      dominancePct: params.global.btcDominance,
    },
    marketRegime: {
      label: marketLabel,
      breadth24hPct: marketBreadth24h,
      broadStrengthSectors,
      narrowPumpSectors,
      weakeningSectors,
      summary: marketSummary,
    },
    sectors,
    accumulationSignals,
    sectorOutperformers,
    abnormalMcVol,
    weakeningSignals,
    topOpportunities,
    methodology:
      "VERA evaluates the top-100 non-stablecoin CoinMarketCap listings using deterministic decimal.js scoring across 7 weighted sector dimensions: Aggregate MC Movement (18%), Volume Expansion (18%), Relative Performance vs BTC (16%), Multi-Timeframe Momentum (14%), Sector Outperformer Ratio (12%), Market Breadth (12%), and Activity Persistence (10%).",
    limitations: [
      "Derived from CoinMarketCap spot listings, tags, volume, and multi-timeframe returns; on-chain orderbook depth and wallet attribution are not inferred.",
      "Accumulation-like signals describe observed high-volume / muted-price divergence only and cannot prove institutional accumulation or guarantee future price movement.",
      "Single-snapshot cross-sectional turnover z-scores compare assets against top-100 peers rather than each token's multi-year baseline.",
    ],
    meta: params.meta,
  };
}

export async function getVeraIntelligence(
  ctx?: CmcCallContext
): Promise<VeraIntelligenceSnapshot> {
  const { value } = await appCache.getOrSet("vera:intelligence:v1", 120, async () => {
    const [globalRes, listingsRes] = await Promise.all([
      fetchCmcGlobalMetrics(ctx),
      fetchCmcMarketListings({ start: 1, limit: 100 }, ctx),
    ]);

    return computeVeraIntelligenceFromQuotes({
      listings: listingsRes.data,
      global: globalRes.data,
      meta: {
        global: globalRes.meta,
        listings: listingsRes.meta,
      },
    });
  });

  return value;
}
