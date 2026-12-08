import type {
  AssetProfileInfo,
  AssetQuote,
  HistoricalQuotePoint,
} from "@/src/shared/types";

export type RiskLevel = "CALM" | "MODERATE" | "HIGH_RISK";

export interface RiskXrayCheck {
  id: string;
  label: string;
  score: number; // 0 to 100 (higher = safer / calmer / more transparent)
  status: RiskLevel;
  metricBadge: string;
  explanation: string;
}

export interface CoinRiskXrayReport {
  overallScore: number; // 0 to 100
  level: RiskLevel;
  levelLabel: string;
  summary: string;
  spokenSummary: string;
  checks: RiskXrayCheck[];
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function levelOf(score: number): RiskLevel {
  if (score >= 70) return "CALM";
  if (score >= 45) return "MODERATE";
  return "HIGH_RISK";
}

function levelLabelOf(level: RiskLevel): string {
  switch (level) {
    case "CALM":
      return "Calm";
    case "MODERATE":
      return "Moderate";
    case "HIGH_RISK":
      return "High Risk";
  }
}

export function computeCoinRiskXray(params: {
  quote: AssetQuote;
  info?: AssetProfileInfo | null;
  points?: HistoricalQuotePoint[];
}): CoinRiskXrayReport {
  const { quote, info, points = [] } = params;
  const mc = Number(quote.marketCapUsd ?? 0);
  const vol = Number(quote.volume24hUsd ?? 0);
  const rank = quote.rank ?? 999;

  // 1. Trading Liquidity Check (25%)
  const turnoverPct = mc > 0 ? (vol / mc) * 100 : 0;
  let liquidityScore = 40;
  if (vol >= 500_000_000) liquidityScore = 92;
  else if (vol >= 100_000_000) liquidityScore = 82;
  else if (vol >= 25_000_000) liquidityScore = 70;
  else if (vol >= 5_000_000) liquidityScore = 54;
  else if (vol >= 1_000_000) liquidityScore = 38;
  else liquidityScore = 20;

  if (turnoverPct > 0 && turnoverPct < 0.8) {
    liquidityScore = Math.max(18, liquidityScore - 18);
  } else if (turnoverPct > 45) {
    // Extreme speculative churn slightly lowers calmness score
    liquidityScore = Math.max(40, liquidityScore - 10);
  }
  liquidityScore = Math.round(clamp(liquidityScore, 0, 100));

  const liquidityCheck: RiskXrayCheck = {
    id: "liquidity",
    label: "Trading Liquidity",
    score: liquidityScore,
    status: levelOf(liquidityScore),
    metricBadge:
      vol >= 1_000_000_000
        ? `$${(vol / 1_000_000_000).toFixed(2)}B / 24h`
        : vol >= 1_000_000
          ? `$${(vol / 1_000_000).toFixed(1)}M / 24h`
          : `$${Math.round(vol).toLocaleString("en-US")} / 24h`,
    explanation:
      liquidityScore >= 70
        ? "Heavy daily trading makes it easy to buy or sell without big price jumps."
        : liquidityScore >= 45
          ? "Moderate daily trading volume. Large orders can still move the price."
          : "Thin trading volume. Buying or selling quickly can cause sharp slippage.",
  };

  // 2. Price Wildness / Volatility Check from OHLCV (25%)
  const closes = points
    .map((p) => Number(p.closeUsd ?? p.priceUsd ?? NaN))
    .filter((v) => Number.isFinite(v) && v > 0);

  let annVolPct = 65;
  let maxDrawdownPct = 0;
  if (closes.length >= 4) {
    const rets: number[] = [];
    let peak = closes[0] ?? 0;
    for (let i = 0; i < closes.length; i++) {
      const c = closes[i] ?? 0;
      if (c > peak) peak = c;
      if (peak > 0) {
        const dd = ((c - peak) / peak) * 100;
        if (dd < maxDrawdownPct) maxDrawdownPct = dd;
      }
      if (i > 0) {
        const prev = closes[i - 1] ?? 0;
        if (prev > 0 && c > 0) rets.push(Math.log(c / prev));
      }
    }
    if (rets.length >= 2) {
      const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
      const variance =
        rets.reduce((acc, r) => acc + (r - mean) ** 2, 0) / (rets.length - 1);
      annVolPct = Math.sqrt(variance * 365) * 100;
    }
  } else {
    const p24 = Math.abs(quote.percentChange24h ?? 0);
    annVolPct = Math.max(30, p24 * 12);
  }

  const volPenalty = clamp((annVolPct - 25) * 0.65, 0, 72);
  const ddPenalty = clamp(Math.abs(maxDrawdownPct) * 0.35, 0, 20);
  const calmnessScore = Math.round(clamp(96 - volPenalty - ddPenalty, 12, 95));

  const volatilityCheck: RiskXrayCheck = {
    id: "volatility",
    label: "Daily Price Calmness",
    score: calmnessScore,
    status: levelOf(calmnessScore),
    metricBadge: `${annVolPct.toFixed(0)}% yr swing`,
    explanation:
      calmnessScore >= 70
        ? "Price moves have been relatively steady compared to typical crypto coins."
        : calmnessScore >= 45
          ? "Noticeable daily ups and downs. Expect bumpy rides over short periods."
          : "Very wide price swings recently. Prices can jump or drop sharply in a single day.",
  };

  // 3. Coin Age & Track Record Check (20%)
  let ageYears: number | null = null;
  if (info?.dateLaunched) {
    const launched = new Date(info.dateLaunched).getTime();
    if (Number.isFinite(launched)) {
      ageYears = Math.max(0, (Date.now() - launched) / (365.25 * 86_400_000));
    }
  }

  let maturityScore = 50;
  if (rank <= 10) maturityScore = 92;
  else if (rank <= 30) maturityScore = 82;
  else if (rank <= 100) maturityScore = 68;
  else if (rank <= 300) maturityScore = 48;
  else maturityScore = 30;

  if (ageYears !== null) {
    if (ageYears >= 5) maturityScore = Math.min(96, maturityScore + 8);
    else if (ageYears < 0.5) maturityScore = Math.max(18, maturityScore - 22);
    else if (ageYears < 1.5) maturityScore = Math.max(25, maturityScore - 10);
  }
  maturityScore = Math.round(clamp(maturityScore, 10, 98));

  const maturityCheck: RiskXrayCheck = {
    id: "maturity",
    label: "Age & Track Record",
    score: maturityScore,
    status: levelOf(maturityScore),
    metricBadge:
      ageYears !== null
        ? `${ageYears >= 1 ? `${ageYears.toFixed(1)} yrs` : `${Math.max(1, Math.round(ageYears * 12))} mos`} · #${rank < 999 ? rank : "N/A"}`
        : `Rank #${rank < 999 ? rank : "N/A"}`,
    explanation:
      maturityScore >= 70
        ? "Well established coin with a longer market history and top tier ranking."
        : maturityScore >= 45
          ? "Mid-stage project with some history, though still less proven than top giants."
          : "Younger or smaller ranked coin with a shorter track record and higher uncertainty.",
  };

  // 4. Official Links & Contract Transparency (15%)
  let transparencyScore = 55;
  if (info) {
    let pts = 30;
    if (info.urls.website.length > 0) pts += 18;
    if (info.urls.explorer.length > 0) pts += 15;
    if (info.urls.technicalDoc.length > 0) pts += 12;
    if (info.urls.sourceCode.length > 0) pts += 15;
    if (info.urls.twitter.length > 0) pts += 10;
    if (info.notice) pts -= 25;
    transparencyScore = Math.round(clamp(pts, 15, 98));
  }

  const transparencyCheck: RiskXrayCheck = {
    id: "transparency",
    label: "Official Links & Safety",
    score: transparencyScore,
    status: levelOf(transparencyScore),
    metricBadge: info?.notice
      ? "CMC Notice Flag"
      : info && info.contracts.length > 0
        ? `${info.contracts.length} verified contract${info.contracts.length === 1 ? "" : "s"}`
        : "Native chain",
    explanation: info?.notice
      ? "CoinMarketCap placed an active warning notice on this coin. Read it carefully before interacting."
      : transparencyScore >= 70
        ? "Verified website, explorer, documentation, and official contract info are published on CoinMarketCap."
        : "Some official links or documentation are missing. Double check sources carefully.",
  };

  // 5. Short-Term Swing Pressure (15%)
  const abs24 = Math.abs(quote.percentChange24h ?? 0);
  const abs7d = Math.abs(quote.percentChange7d ?? 0);
  let swingScore = 90 - abs24 * 2.2 - abs7d * 0.7;
  swingScore = Math.round(clamp(swingScore, 15, 94));

  const swingCheck: RiskXrayCheck = {
    id: "swing",
    label: "Short-Term Move Heat",
    score: swingScore,
    status: levelOf(swingScore),
    metricBadge: `24h ${(quote.percentChange24h ?? 0) >= 0 ? "+" : ""}${(quote.percentChange24h ?? 0).toFixed(1)}%`,
    explanation:
      swingScore >= 70
        ? "Recent price action is steady without an extreme vertical spike or sudden crash."
        : swingScore >= 45
          ? "Active short-term movement right now. Chasing fast candles carries extra pullback risk."
          : "Heated short-term move in progress. Big 24h moves often snap back quickly.",
  };

  const overallScore = Math.round(
    liquidityScore * 0.25 +
      calmnessScore * 0.25 +
      maturityScore * 0.2 +
      transparencyScore * 0.15 +
      swingScore * 0.15
  );
  const level = levelOf(overallScore);
  const levelLabel = levelLabelOf(level);

  const summary =
    level === "CALM"
      ? `${quote.name} scores ${overallScore}/100 (${levelLabel}). It combines solid trading liquidity, established history, and transparent CoinMarketCap records, though all crypto still carries market risk.`
      : level === "MODERATE"
        ? `${quote.name} scores ${overallScore}/100 (${levelLabel}). It has real market activity, with noticeable price swings that beginners should understand before jumping in.`
        : `${quote.name} scores ${overallScore}/100 (${levelLabel}). Higher volatility, thinner liquidity, or sharp recent moves make this a higher-risk coin to watch carefully.`;

  const spokenSummary = `${quote.name} has a Safety and Risk X-Ray score of ${overallScore} out of 100, which rates as ${levelLabel}. ${summary} Remember, this check looks at live market numbers and is for learning, not financial advice.`;

  return {
    overallScore,
    level,
    levelLabel,
    summary,
    spokenSummary,
    checks: [
      liquidityCheck,
      volatilityCheck,
      maturityCheck,
      transparencyCheck,
      swingCheck,
    ],
  };
}
