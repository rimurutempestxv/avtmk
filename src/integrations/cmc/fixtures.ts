import Decimal from "decimal.js";
import type {
  AssetIdentity,
  AssetQuote,
  GlobalMarketSnapshot,
  HistoricalQuotePoint,
} from "@/src/shared/types";

/**
 * Deterministic development/demo fixture catalog.
 * STRICT RULE (Blueprint §12.2 & §16.3):
 * Every record produced here is tagged `dataMode: "DEMO_FIXTURE"` and is ONLY
 * used when live CMC_API_KEY is absent AND demo mode is active.
 */
interface FixtureAssetSeed extends AssetIdentity {
  basePrice: number;
  marketCap: number;
  volume24h: number;
  volumeChange24h?: number;
  tags?: string[];
  driftDaily: number;
  volatility: number;
  change1h: number;
  change24h: number;
  change7d: number;
  change30d: number;
}

export const DEMO_ASSET_SEEDS: FixtureAssetSeed[] = [
  {
    cmcId: 1,
    name: "Bitcoin",
    symbol: "BTC",
    slug: "bitcoin",
    rank: 1,
    isActive: true,
    basePrice: 96420.5,
    marketCap: 1_909_500_000_000,
    volume24h: 41_850_000_000,
    driftDaily: 0.0042,
    volatility: 0.019,
    change1h: 0.34,
    change24h: 2.18,
    change7d: 5.42,
    change30d: 14.85,
  },
  {
    cmcId: 1027,
    name: "Ethereum",
    symbol: "ETH",
    slug: "ethereum",
    rank: 2,
    isActive: true,
    basePrice: 3485.2,
    marketCap: 419_600_000_000,
    volume24h: 23_420_000_000,
    driftDaily: 0.0028,
    volatility: 0.025,
    change1h: -0.18,
    change24h: 1.44,
    change7d: 3.19,
    change30d: 8.64,
  },
  {
    cmcId: 5426,
    name: "Solana",
    symbol: "SOL",
    slug: "solana",
    rank: 4,
    isActive: true,
    basePrice: 214.8,
    marketCap: 102_300_000_000,
    volume24h: 6_840_000_000,
    driftDaily: 0.0056,
    volatility: 0.038,
    change1h: 0.85,
    change24h: 4.92,
    change7d: 9.75,
    change30d: 21.4,
  },
  {
    cmcId: 1839,
    name: "BNB",
    symbol: "BNB",
    slug: "bnb",
    rank: 5,
    isActive: true,
    basePrice: 678.4,
    marketCap: 97_650_000_000,
    volume24h: 2_310_000_000,
    driftDaily: 0.0019,
    volatility: 0.017,
    change1h: 0.12,
    change24h: 0.78,
    change7d: 2.15,
    change30d: 6.1,
  },
  {
    cmcId: 52,
    name: "XRP",
    symbol: "XRP",
    slug: "xrp",
    rank: 3,
    isActive: true,
    basePrice: 2.34,
    marketCap: 134_200_000_000,
    volume24h: 8_920_000_000,
    driftDaily: 0.0031,
    volatility: 0.032,
    change1h: -0.45,
    change24h: -1.82,
    change7d: 4.1,
    change30d: 11.2,
  },
  {
    cmcId: 2010,
    name: "Cardano",
    symbol: "ADA",
    slug: "cardano",
    rank: 9,
    isActive: true,
    basePrice: 0.985,
    marketCap: 34_600_000_000,
    volume24h: 1_540_000_000,
    driftDaily: 0.0012,
    volatility: 0.03,
    change1h: -0.22,
    change24h: -2.65,
    change7d: -1.4,
    change30d: 3.9,
  },
  {
    cmcId: 1975,
    name: "Chainlink",
    symbol: "LINK",
    slug: "chainlink",
    rank: 12,
    isActive: true,
    basePrice: 22.75,
    marketCap: 14_520_000_000,
    volume24h: 980_000_000,
    driftDaily: 0.0035,
    volatility: 0.029,
    change1h: 0.64,
    change24h: 3.12,
    change7d: 7.8,
    change30d: 12.6,
  },
  {
    cmcId: 5805,
    name: "Avalanche",
    symbol: "AVAX",
    slug: "avalanche",
    rank: 13,
    isActive: true,
    basePrice: 41.2,
    marketCap: 16_850_000_000,
    volume24h: 845_000_000,
    driftDaily: 0.0015,
    volatility: 0.034,
    change1h: -0.51,
    change24h: -3.14,
    change7d: -2.85,
    change30d: 4.7,
  },
  {
    cmcId: 20947,
    name: "Sui",
    symbol: "SUI",
    slug: "sui",
    rank: 14,
    isActive: true,
    basePrice: 3.42,
    marketCap: 10_240_000_000,
    volume24h: 1_620_000_000,
    driftDaily: 0.0049,
    volatility: 0.042,
    change1h: 1.15,
    change24h: 6.34,
    change7d: 12.2,
    change30d: 18.9,
  },
  {
    cmcId: 29999,
    name: "Sui Classic (Demo Duplicate)",
    symbol: "SUI",
    slug: "sui-classic-demo",
    rank: 2450,
    isActive: true,
    basePrice: 0.042,
    marketCap: 4_200_000,
    volume24h: 125_000,
    driftDaily: -0.001,
    volatility: 0.05,
    change1h: 0.0,
    change24h: -4.1,
    change7d: -9.5,
    change30d: -15.2,
  },
  {
    cmcId: 7083,
    name: "Uniswap",
    symbol: "UNI",
    slug: "uniswap",
    rank: 21,
    isActive: true,
    basePrice: 12.65,
    marketCap: 7_590_000_000,
    volume24h: 495_000_000,
    driftDaily: 0.0021,
    volatility: 0.028,
    change1h: 0.28,
    change24h: 1.95,
    change7d: 3.45,
    change30d: 7.4,
  },
  {
    cmcId: 32196,
    name: "Hyperliquid",
    symbol: "HYPE",
    slug: "hyperliquid",
    rank: 11,
    isActive: true,
    basePrice: 28.45,
    marketCap: 9_510_000_000,
    volume24h: 740_000_000,
    driftDaily: 0.0061,
    volatility: 0.045,
    change1h: 1.42,
    change24h: 8.64,
    change7d: 16.4,
    change30d: 29.8,
  },
  {
    cmcId: 74,
    name: "Dogecoin",
    symbol: "DOGE",
    slug: "dogecoin",
    rank: 7,
    isActive: true,
    basePrice: 0.342,
    marketCap: 50_400_000_000,
    volume24h: 3_620_000_000,
    driftDaily: 0.0024,
    volatility: 0.039,
    change1h: -0.31,
    change24h: -4.28,
    change7d: -2.1,
    change30d: 9.4,
  },
  {
    cmcId: 6636,
    name: "Polkadot",
    symbol: "DOT",
    slug: "polkadot",
    rank: 18,
    isActive: true,
    basePrice: 7.82,
    marketCap: 11_900_000_000,
    volume24h: 420_000_000,
    driftDaily: -0.0008,
    volatility: 0.031,
    change1h: -0.44,
    change24h: -5.12,
    change7d: -4.8,
    change30d: -3.2,
  },
  {
    cmcId: 6535,
    name: "NEAR Protocol",
    symbol: "NEAR",
    slug: "near-protocol",
    rank: 19,
    isActive: true,
    basePrice: 5.94,
    marketCap: 7_150_000_000,
    volume24h: 510_000_000,
    driftDaily: 0.0018,
    volatility: 0.036,
    change1h: -0.29,
    change24h: -3.76,
    change7d: -1.9,
    change30d: 5.1,
  },
];

export function getFixtureMap(): AssetIdentity[] {
  return DEMO_ASSET_SEEDS.map(({ cmcId, name, symbol, slug, rank, isActive }) => ({
    cmcId,
    name,
    symbol,
    slug,
    rank,
    isActive,
  }));
}

export function getFixtureQuotes(cmcIds?: number[]): AssetQuote[] {
  const nowIso = new Date().toISOString();
  const quoteTs = new Date(Date.now() - 35_000).toISOString();
  const targets = cmcIds?.length
    ? DEMO_ASSET_SEEDS.filter((a) => cmcIds.includes(a.cmcId))
    : DEMO_ASSET_SEEDS.filter((a) => a.rank !== null && a.rank <= 50);

  return targets.map((seed) => ({
    cmcId: seed.cmcId,
    name: seed.name,
    symbol: seed.symbol,
    slug: seed.slug,
    rank: seed.rank,
    priceUsd: new Decimal(seed.basePrice).toFixed(seed.basePrice < 5 ? 4 : 2),
    marketCapUsd: new Decimal(seed.marketCap).toFixed(2),
    volume24hUsd: new Decimal(seed.volume24h).toFixed(2),
    volumeChange24h:
      seed.volumeChange24h ??
      Number(
        (
          (seed.change24h >= 0 ? 18 : -6) +
          ((seed.cmcId * 17) % 45)
        ).toFixed(2)
      ),
    marketCapDominance: Number(
      ((seed.marketCap / 3_348_500_000_000) * 100).toFixed(2)
    ),
    percentChange1h: seed.change1h,
    percentChange24h: seed.change24h,
    percentChange7d: seed.change7d,
    percentChange30d: seed.change30d,
    percentChange60d: Number((seed.change30d * 1.35).toFixed(2)),
    percentChange90d: Number((seed.change30d * 1.6).toFixed(2)),
    tags: seed.tags ?? [],
    quoteTimestamp: quoteTs,
    retrievedAt: nowIso,
    source: "coinmarketcap",
    dataMode: "DEMO_FIXTURE",
  }));
}

export function getFixtureGlobalMetrics(): GlobalMarketSnapshot {
  const nowIso = new Date().toISOString();
  const quoteTs = new Date(Date.now() - 45_000).toISOString();
  return {
    totalMarketCapUsd: "3348500000000.00",
    totalVolume24hUsd: "136400000000.00",
    btcDominance: 57.02,
    ethDominance: 12.53,
    activeCryptocurrencies: 10412,
    totalMarketCapChange24h: 1.84,
    quoteTimestamp: quoteTs,
    retrievedAt: nowIso,
    source: "coinmarketcap",
    dataMode: "DEMO_FIXTURE",
  };
}

/**
 * Generates deterministic daily historical series ending today (UTC midnight aligned)
 * so multi-asset comparisons align cleanly and calculations are 100% reproducible.
 */
export function getFixtureHistoricalQuotes(
  cmcId: number,
  days: number
): HistoricalQuotePoint[] {
  const seed = DEMO_ASSET_SEEDS.find((a) => a.cmcId === cmcId);
  if (!seed) return [];

  const boundedDays = Math.min(Math.max(days, 2), 365);
  const nowIso = new Date().toISOString();
  const todayUtc = new Date();
  todayUtc.setUTCHours(0, 0, 0, 0);

  // Build series backward from endPrice so end point equals current fixture price
  const points: HistoricalQuotePoint[] = [];
  const multipliers: number[] = new Array(boundedDays + 1).fill(1);

  for (let i = boundedDays - 1; i >= 0; i--) {
    const wave =
      Math.sin((i + seed.cmcId * 0.13) * 0.45) * seed.volatility * 0.7 +
      Math.cos((i * 0.21) + seed.cmcId * 0.07) * seed.volatility * 0.45;
    const stepReturn = seed.driftDaily + wave;
    multipliers[i] = (multipliers[i + 1] ?? 1) / (1 + stepReturn);
  }

  for (let i = 0; i <= boundedDays; i++) {
    const dt = new Date(todayUtc.getTime() - (boundedDays - i) * 86_400_000);
    const mult = multipliers[i] ?? 1;
    const price = new Decimal(seed.basePrice).times(mult);
    const mc = new Decimal(seed.marketCap).times(mult);

    // Deterministic volume pattern with an observable recent volume uptick on final day for demo z-score
    const volWave = 1 + Math.sin((i + seed.cmcId) * 0.6) * 0.18;
    const lastDayBoost = i === boundedDays && seed.cmcId === 5426 ? 1.85 : 1.0;
    const vol = new Decimal(seed.volume24h).times(volWave).times(lastDayBoost);

    points.push({
      cmcId: seed.cmcId,
      timestamp: dt.toISOString(),
      priceUsd: price.toFixed(seed.basePrice < 5 ? 4 : 2),
      volume24hUsd: vol.toFixed(2),
      marketCapUsd: mc.toFixed(2),
      retrievedAt: nowIso,
      source: "coinmarketcap",
      dataMode: "DEMO_FIXTURE",
    });
  }

  return points;
}
