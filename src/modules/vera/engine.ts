import Decimal from "decimal.js";
import {
  fetchCmcCategories,
  fetchCmcFearAndGreed,
  fetchCmcGlobalMetrics,
  fetchCmcMarketListings,
  fetchCmcTrendingRadar,
  type CmcCallContext,
  type CmcCallMeta,
} from "@/src/integrations/cmc/client";
import { appCache } from "@/src/shared/cache";
import type {
  AssetQuote,
  CmcCategoryItem,
  DataMode,
  FearAndGreedSnapshot,
  GlobalMarketSnapshot,
  TrendingRadarPayload,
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
  fearAndGreed?: FearAndGreedSnapshot | null;
  cmcCategories?: CmcCategoryItem[];
  trendingRadar?: TrendingRadarPayload | null;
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
    name: "DeFi & Trading Apps",
    narrativeTag: "Apps for swapping, lending & trading",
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
    name: "AI & Tech Networks",
    narrativeTag: "AI tools & shared computing power",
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
    name: "Speed & Scaling",
    narrativeTag: "Faster, cheaper networks built on top of Ethereum",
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
    name: "Real-World Assets & Data",
    narrativeTag: "Real-world money & live price feeds on crypto",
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
    name: "Meme Coins",
    narrativeTag: "Community & internet-trend coins",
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
    name: "Privacy Coins",
    narrativeTag: "Coins built for private payments",
    tagPatterns: ["privacy"],
    symbols: new Set(["XMR", "ZEC", "DASH", "ROSE", "SCRT", "MINA", "DCR"]),
  },
  {
    id: "payments-cex",
    name: "Payments & Exchanges",
    narrativeTag: "Coins for sending money & crypto exchanges",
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
    name: "Major Blockchains",
    narrativeTag: "The main networks like Bitcoin, Ethereum & Solana",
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
      regimeExplanation = `Just one coin jumping: ${leaderRaw?.symbol} is up +${round2(leader24h)}%, while only ${pos24hCount} out of ${assets.length} coins in ${def.name} are green. Don't confuse one hot coin with the whole group being strong.`;
    } else if (breadth24hPct >= 60 && compositeScore >= 56) {
      regime = "BROAD_STRENGTH";
      regimeExplanation = `The whole group is moving up together: ${pos24hCount} out of ${assets.length} coins in ${def.name} are up today, with trading activity growing ${round1(avgVolChange)}%.`;
    } else if (
      volumeExpansionScore >= 60 &&
      Math.abs(sectorMedian24h) <= 3.5 &&
      breadth24hPct >= 35
    ) {
      regime = "ACCUMULATING";
      regimeExplanation = `Quiet interest building: trading in ${def.name} jumped ${round1(avgVolChange)}% even though prices barely moved (${round2(sectorMedian24h)}%). People are actively trading here before any big breakout.`;
    } else if (breadth24hPct <= 35 && compositeScore < 46) {
      regime = "WEAKENING";
      regimeExplanation = `Cooling off: only ${pos24hCount} of ${assets.length} coins in ${def.name} are green today, and the group is falling ${Math.abs(round2(relVsBtc24h))}% behind Bitcoin.`;
    } else {
      regime = "ROTATING";
      regimeExplanation = `Mixed moves in ${def.name}: ${pos24hCount} of ${assets.length} coins are green today (${round1(breadth24hPct)}%), sitting ${relVsBtc24h >= 0 ? `${round2(relVsBtc24h)}% ahead of` : `${Math.abs(round2(relVsBtc24h))}% behind`} Bitcoin.`;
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
        `${a.symbol} trading jumped ${vChg >= 0 ? "+" : ""}${round1(vChg)}% while its price stayed calm (${p24 >= 0 ? "+" : ""}${round2(p24)}%)`,
        `A lot more people are buying and selling ${a.name} today (${tz.turnoverPct}% of its total value traded in 24h), yet its price hasn't shot up yet. That often happens when buyers are quietly loading up.`,
        [
          `Trading activity: ${vChg >= 0 ? "+" : ""}${round1(vChg)}%`,
          `24h price move: ${p24 >= 0 ? "+" : ""}${round2(p24)}%`,
          `Traded today: ${tz.turnoverPct}% of size`,
        ],
        "High trading with a calm price shows heavy buying and selling, but it does not guarantee the price will go up."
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
        `${a.symbol} is beating ${sec.sectorName} by +${round2(vsSector)}%`,
        `${a.name} is leading the ${sec.sectorName} group today, up +${round2(vsSector)}% more than the typical coin in its group and +${round2(vsBtc)}% ahead of Bitcoin${sec.regime === "BROAD_STRENGTH" ? ", while the whole group is rising together." : ", standing out even though the rest of its group is mixed."}`,
        [
          `Ahead of group: +${round2(vsSector)}%`,
          `Ahead of Bitcoin: +${round2(vsBtc)}%`,
          `Group mood: ${sec.regime === "BROAD_STRENGTH" ? "Whole group strong" : sec.regime === "NARROW_LEADER" ? "1 coin leading" : "Mixed"}`,
        ],
        "This compares today's gains only, and a fast leader can still cool off if the rest of its group doesn't follow."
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
        `${a.symbol} is seeing unusually heavy trading (${tz.turnoverPct}% of its value today)`,
        `Compared to its size, ${a.name} is trading far more actively than normal: ${tz.turnoverPct}% of its total market value changed hands in 24h (vs ${round2(meanTurnover)}% for the average top coin), with trading up ${vChg >= 0 ? "+" : ""}${round1(vChg)}%.`,
        [
          `Unusually busy: ${tz.z}x above avg`,
          `Traded today: ${tz.turnoverPct}% of size`,
          `Trading change: ${vChg >= 0 ? "+" : ""}${round1(vChg)}%`,
        ],
        "Unusually heavy trading tells you attention is spiking right now, not why or which direction price will go next."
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
        `${a.symbol} is slipping today (${round2(p24)}%) and this week (${round2(p7d)}%)`,
        `${a.name} is falling ${Math.abs(round2(vsBtc))}% behind Bitcoin today and has stayed down over the past 7 days (${round2(p7d)}%), showing buyers are stepping back for now.`,
        [
          `Today: ${round2(p24)}%`,
          `7 days: ${round2(p7d)}%`,
          `vs Bitcoin: ${round2(vsBtc)}%`,
        ],
        "Recent drops only show what happened so far, and they don't guarantee whether the price will bounce or keep falling."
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
        reasons.push(`its whole group (${sec.sectorName}) is rising together`);
      } else if (sec.regime === "ACCUMULATING") {
        score += 22;
        reasons.push(`quiet trading interest is building in ${sec.sectorName}`);
      } else {
        score += sec.sectorScore * 0.22;
      }

      // Relative vs BTC (25 pts)
      const vsBtc = p24 - btc24h;
      if (vsBtc > 0) {
        score += Math.min(25, 10 + vsBtc * 2.2);
        reasons.push(`it is beating Bitcoin by +${round2(vsBtc)}% today`);
      }

      // Multi-timeframe persistence (25 pts)
      const tfPos = [p24 > 0, p7d > 0, p30d > 0].filter(Boolean).length;
      score += tfPos * 8.3;
      if (tfPos >= 2) {
        reasons.push(`it stayed green across ${tfPos} of 3 timeframes (day, week, month)`);
      }

      // Volume confirmation (25 pts)
      if (vChg > 10 || tz.turnoverPct > 7) {
        score += Math.min(25, 10 + Math.max(0, vChg) * 0.25 + tz.turnoverPct * 0.6);
        reasons.push(
          `real trading activity backs it up (${vChg >= 0 ? "+" : ""}${round1(vChg)}% more trading today)`
        );
      }

      if (score < 54) return null;

      return buildBaseSignal(
        a,
        "TOP_OPPORTUNITY",
        score,
        `${a.symbol} has strong backing right now (score ${round1(score)}/100)`,
        reasons.length > 0
          ? `VERA highlighted ${a.name} because ${reasons.join(", and ")}.`
          : `Backed by steady gains and activity across ${sec.sectorName}.`,
        [
          `Proof score: ${round1(clamp(score, 0, 100))}/100`,
          `Group: ${sec.sectorName} (${sec.sectorScore}/100)`,
          `Today ${p24 >= 0 ? "+" : ""}${round2(p24)}% · Week ${p7d >= 0 ? "+" : ""}${round2(p7d)}%`,
        ],
        "This score summarizes live market strength and trading data, and it is for learning and research, not financial advice."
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
  let marketLabel = "Money Moving Between Groups";
  if (marketBreadth24h >= 65 && broadStrengthSectors >= 3) {
    marketLabel = "Most of Crypto is Rising";
  } else if (marketBreadth24h <= 35 && weakeningSectors >= 3) {
    marketLabel = "Most of Crypto is Cooling Off";
  } else if (narrowPumpSectors >= 2) {
    marketLabel = "Only a Few Coins Jumping";
  }

  const marketSummary = topSector
    ? `${marketBreadth24h}% of the top ${universe.length} coins are green today, with Bitcoin at ${btc24h >= 0 ? "+" : ""}${round2(btc24h)}%. Right now, ${topSector.name} has the strongest overall activity (score ${topSector.compositeScore}/100, with ${topSector.metrics.breadth24hPct}% of its coins rising).`
    : `Watching ${universe.length} top crypto coins across ${sectors.length} market groups.`;

  return {
    engineName: "VERA",
    engineFullName: "Verity Engine for Regime & Anomaly Analytics",
    personaSummary:
      "VERA watches the top 100 crypto coins around the clock. She tracks where money is moving, tells you if a whole group is rising or just one coin is jumping, and explains why coins are getting attention in plain English.",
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
      "VERA scores each crypto group from 0 to 100 using 7 simple checks on live CoinMarketCap data: total value moving up (18%), more people trading (18%), beating Bitcoin (16%), steady trend across day/week/month (14%), standout winners (12%), how many coins in the group are rising together (12%), and whether the interest is lasting (10%).",
    limitations: [
      "VERA uses live CoinMarketCap prices, trading volume, and market size. She cannot see private wallets or hidden exchange order books.",
      "Quiet buying signals only show heavy trading while price stays calm; they cannot prove who is buying or guarantee prices will rise.",
      "All scores and notes are for learning and research only, never financial advice.",
    ],
    meta: params.meta,
  };
}

export async function getVeraIntelligence(
  ctx?: CmcCallContext
): Promise<VeraIntelligenceSnapshot> {
  const { value } = await appCache.getOrSet("vera:intelligence:v2", 180, async () => {
    const [globalRes, listingsRes, fgRes, catRes, trendRes] = await Promise.all([
      fetchCmcGlobalMetrics(ctx),
      fetchCmcMarketListings({ start: 1, limit: 100 }, ctx),
      fetchCmcFearAndGreed(ctx).catch(() => null),
      fetchCmcCategories(40, ctx).catch(() => null),
      fetchCmcTrendingRadar(10, ctx).catch(() => null),
    ]);

    const snapshot = computeVeraIntelligenceFromQuotes({
      listings: listingsRes.data,
      global: globalRes.data,
      meta: {
        global: globalRes.meta,
        listings: listingsRes.meta,
      },
    });

    return {
      ...snapshot,
      fearAndGreed: fgRes?.data ?? null,
      cmcCategories: (catRes?.data ?? []).slice(0, 12),
      trendingRadar: trendRes?.data ?? null,
    };
  });

  return value;
}
