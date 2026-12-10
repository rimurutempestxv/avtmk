import type {
  AssetIdentity,
  AssetQuote,
  FearAndGreedSnapshot,
  HistoricalQuotePoint,
} from "@/src/shared/types";

export interface RealityPoint {
  timestamp: string;
  price: number;
}

export interface CoinRealityBrief {
  riskLabel: "Low" | "Moderate" | "Medium" | "High" | "Very High";
  riskSegments: 1 | 2 | 3 | 4 | 5;
  avgDailyMovePct: number;
  dailyDollarMoveOn100: number;
  dailyMoveSampleDays: number;
  sizeLabel: "Giant" | "Large" | "Mid-size" | "Small" | "Micro";
  sizeSentence: string;
  moodLabel: string | null;
  moodValue: number | null;
  moodSentence: string | null;
  crashHeadline: string;
  crashSubtitle: string;
  drops50Count: number;
  drops25Count: number;
  worstDrawdownPct: number;
  startDateLabel: string | null;
  endDateLabel: string | null;
}

export interface PracticeTradeAction {
  dayIndex: number;
  timestamp: string;
  type: "SELL" | "BUY";
  price: number;
  portfolioUsd: number;
}

export interface PracticeSummary {
  stakeUsd: number;
  finalUserUsd: number;
  userReturnPct: number;
  finalHoldUsd: number;
  holdReturnPct: number;
  diffVsHoldUsd: number;
  worstDipPct: number;
  tradesCount: number;
  nerveHeadline: string;
  nerveTakeaway: string;
  veraRecapScript: string;
}

export function extractClosingSeries(
  points: readonly HistoricalQuotePoint[]
): RealityPoint[] {
  return points
    .map((p) => {
      const raw = p.closeUsd ?? p.priceUsd;
      const price = raw ? Number(raw) : NaN;
      return { timestamp: p.timestamp, price };
    })
    .filter((p) => Number.isFinite(p.price) && p.price > 0);
}

function formatCompactMoneyPlain(usd: number): string {
  if (!Number.isFinite(usd) || usd <= 0) return "$0";
  if (usd >= 1e12) return `$${(usd / 1e12).toFixed(2)} trillion`;
  if (usd >= 1e9) return `$${(usd / 1e9).toFixed(1)} billion`;
  if (usd >= 1e6) return `$${(usd / 1e6).toFixed(1)} million`;
  return `$${usd.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

function formatMonthYear(iso: string | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return null;
  return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

function formatDayDate(iso: string | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return null;
  return d.toLocaleDateString("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function countPhrase(n: number): string {
  if (n === 1) return "once";
  if (n === 2) return "twice";
  return `${n} times`;
}

/**
 * Count distinct drawdown episodes where price falls at least `thresholdPct`
 * from a running peak, resetting once price recovers meaningfully off the trough.
 */
export function countDrawdownEpisodes(
  prices: readonly number[],
  thresholdPct: number
): number {
  if (prices.length < 2) return 0;
  let peak = prices[0] ?? 0;
  let inDrawdown = false;
  let trough = peak;
  let episodes = 0;

  for (let i = 1; i < prices.length; i++) {
    const p = prices[i] ?? 0;
    if (p <= 0) continue;

    if (!inDrawdown) {
      if (p > peak) {
        peak = p;
      } else if (peak > 0) {
        const dropPct = ((peak - p) / peak) * 100;
        if (dropPct >= thresholdPct) {
          episodes += 1;
          inDrawdown = true;
          trough = p;
        }
      }
    } else {
      if (p < trough) {
        trough = p;
      } else if (trough > 0) {
        const reboundPct = ((p - trough) / trough) * 100;
        // Require a real recovery (+25% off trough or surpassing prior peak)
        // before counting a brand-new crash episode.
        if (reboundPct >= 25 || p >= peak) {
          inDrawdown = false;
          peak = p;
        }
      }
    }
  }

  return episodes;
}

export function computeMaxDrawdownPercent(prices: readonly number[]): number {
  if (prices.length < 2) return 0;
  let peak = prices[0] ?? 0;
  let maxDd = 0;
  for (const p of prices) {
    if (p > peak) peak = p;
    if (peak > 0) {
      const dd = ((p - peak) / peak) * 100;
      if (dd < maxDd) maxDd = dd;
    }
  }
  return maxDd;
}

export function computeTypicalDailyMovePct(prices: readonly number[]): number {
  if (prices.length < 2) return 0;
  const moves: number[] = [];
  for (let i = 1; i < prices.length; i++) {
    const prev = prices[i - 1] ?? 0;
    const curr = prices[i] ?? 0;
    if (prev > 0 && curr > 0) {
      moves.push((Math.abs(curr - prev) / prev) * 100);
    }
  }
  if (moves.length === 0) return 0;
  // Use median-blended average so one extreme outlier day doesn't distort normal daily feel
  const sorted = [...moves].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const mean = moves.reduce((a, b) => a + b, 0) / moves.length;
  return (median + mean) / 2;
}

export function computeCoinRealityBrief(params: {
  asset: AssetIdentity;
  quote: AssetQuote;
  historyPoints: readonly HistoricalQuotePoint[];
  fearAndGreed?: FearAndGreedSnapshot | null;
}): CoinRealityBrief {
  const { asset, quote, historyPoints, fearAndGreed } = params;
  const series = extractClosingSeries(historyPoints);
  const prices = series.map((s) => s.price);

  // Recent 90-day slice for everyday daily move feel
  const recent90 = prices.slice(-90);
  let avgDailyMovePct = computeTypicalDailyMovePct(
    recent90.length >= 5 ? recent90 : prices
  );
  if (avgDailyMovePct <= 0 && quote.percentChange24h !== null) {
    avgDailyMovePct = Math.abs(quote.percentChange24h);
  }
  const dailyDollarMoveOn100 = avgDailyMovePct;

  let riskLabel: CoinRealityBrief["riskLabel"] = "Medium";
  let riskSegments: CoinRealityBrief["riskSegments"] = 3;
  if (avgDailyMovePct <= 1.5) {
    riskLabel = "Low";
    riskSegments = 1;
  } else if (avgDailyMovePct <= 3.0) {
    riskLabel = "Moderate";
    riskSegments = 2;
  } else if (avgDailyMovePct <= 5.0) {
    riskLabel = "Medium";
    riskSegments = 3;
  } else if (avgDailyMovePct <= 8.0) {
    riskLabel = "High";
    riskSegments = 4;
  } else {
    riskLabel = "Very High";
    riskSegments = 5;
  }

  // Size in plain English
  const mcap = quote.marketCapUsd ? Number(quote.marketCapUsd) : 0;
  let sizeLabel: CoinRealityBrief["sizeLabel"] = "Mid-size";
  if (mcap >= 100e9) sizeLabel = "Giant";
  else if (mcap >= 10e9) sizeLabel = "Large";
  else if (mcap >= 1e9) sizeLabel = "Mid-size";
  else if (mcap >= 100e6) sizeLabel = "Small";
  else sizeLabel = "Micro";

  const rankPart = asset.rank ? `, which makes it #${asset.rank} in crypto.` : ".";
  const sizeSentence =
    mcap > 0
      ? `All its coins together are worth ${formatCompactMoneyPlain(mcap)}${rankPart}`
      : `Ranked ${asset.rank ? `#${asset.rank}` : "active"} on CoinMarketCap.`;

  // Market mood from official CoinMarketCap Fear & Greed
  let moodLabel: string | null = null;
  let moodValue: number | null = null;
  let moodSentence: string | null = null;
  if (fearAndGreed && Number.isFinite(fearAndGreed.value)) {
    moodValue = Math.round(fearAndGreed.value);
    moodLabel = fearAndGreed.classification;
    if (moodValue <= 25) {
      moodSentence = `${moodValue} out of 100 on the Fear & Greed index. Most people are scared. Prices swing hard on days like these.`;
    } else if (moodValue <= 45) {
      moodSentence = `${moodValue} out of 100 on the Fear & Greed index. Buyers are cautious and dips can feel sharp.`;
    } else if (moodValue <= 55) {
      moodSentence = `${moodValue} out of 100 on the Fear & Greed index. Neither panic nor hype is running the market today.`;
    } else if (moodValue <= 75) {
      moodSentence = `${moodValue} out of 100 on the Fear & Greed index. Confidence is strong, though sudden pullbacks can still catch late buyers.`;
    } else {
      moodSentence = `${moodValue} out of 100 on the Fear & Greed index. Hype is running hot. Sharp shakeouts happen fast when greed peaks.`;
    }
  }

  // Drawdown / crash reality over full history window
  const drops50Count = countDrawdownEpisodes(prices, 50);
  const drops25Count = countDrawdownEpisodes(prices, 25);
  const worstDrawdownPct = computeMaxDrawdownPercent(prices);
  const startMonth = formatMonthYear(series[0]?.timestamp) ?? "the past year";
  const startDateLabel = formatDayDate(series[0]?.timestamp);
  const endDateLabel = formatDayDate(series[series.length - 1]?.timestamp);

  let crashHeadline: string;
  if (drops50Count >= 1) {
    crashHeadline = `It has fallen 50% or more ${countPhrase(drops50Count)} since ${startMonth}`;
  } else if (drops25Count >= 1) {
    crashHeadline = `It has fallen 25% or more ${countPhrase(drops25Count)} since ${startMonth}`;
  } else if (Math.abs(worstDrawdownPct) >= 5) {
    crashHeadline = `Its steepest drop was ${Math.abs(worstDrawdownPct).toFixed(0)}% since ${startMonth}`;
  } else {
    crashHeadline = `Price stayed unusually calm since ${startMonth}`;
  }

  const crashSubtitle =
    startDateLabel && endDateLabel
      ? `Daily closing prices in USD, ${startDateLabel} to ${endDateLabel} (worst dip: ${worstDrawdownPct.toFixed(1)}%)`
      : `Computed from live CoinMarketCap historical closes (worst dip: ${worstDrawdownPct.toFixed(1)}%)`;

  return {
    riskLabel,
    riskSegments,
    avgDailyMovePct,
    dailyDollarMoveOn100,
    dailyMoveSampleDays: Math.min(90, Math.max(1, recent90.length)),
    sizeLabel,
    sizeSentence,
    moodLabel,
    moodValue,
    moodSentence,
    crashHeadline,
    crashSubtitle,
    drops50Count,
    drops25Count,
    worstDrawdownPct,
    startDateLabel,
    endDateLabel,
  };
}

/**
 * Find the steepest historical crash window (up to 90 bars) so a beginner can
 * specifically stress-test their nerve during the coin's toughest real stretch.
 */
export function selectPracticeScenario(
  series: readonly RealityPoint[],
  scenario: "90d" | "1y" | "crash"
): RealityPoint[] {
  if (series.length <= 2) return [...series];
  if (scenario === "90d") {
    return series.slice(-Math.min(90, series.length));
  }
  if (scenario === "1y") {
    return [...series];
  }

  // "crash": locate the peak index leading into the worst max drawdown
  let peakIdx = 0;
  let worstPeakIdx = 0;
  let worstTroughIdx = series.length - 1;
  let worstDd = 0;

  for (let i = 1; i < series.length; i++) {
    const p = series[i]?.price ?? 0;
    const peakPrice = series[peakIdx]?.price ?? 0;
    if (p > peakPrice) {
      peakIdx = i;
    } else if (peakPrice > 0) {
      const dd = (p - peakPrice) / peakPrice;
      if (dd < worstDd) {
        worstDd = dd;
        worstPeakIdx = peakIdx;
        worstTroughIdx = i;
      }
    }
  }

  const start = Math.max(0, worstPeakIdx - 5);
  const end = Math.min(series.length, Math.max(worstTroughIdx + 20, start + 45));
  const slice = series.slice(start, end);
  return slice.length >= 10 ? slice : series.slice(-Math.min(90, series.length));
}

export function summarizePracticeRun(params: {
  coinName: string;
  symbol: string;
  stakeUsd: number;
  startPrice: number;
  endPrice: number;
  finalUserUsd: number;
  worstDipPct: number;
  actions: readonly PracticeTradeAction[];
}): PracticeSummary {
  const {
    coinName,
    symbol,
    stakeUsd,
    startPrice,
    endPrice,
    finalUserUsd,
    worstDipPct,
    actions,
  } = params;

  const finalHoldUsd =
    startPrice > 0 ? stakeUsd * (endPrice / startPrice) : stakeUsd;
  const userReturnPct =
    stakeUsd > 0 ? ((finalUserUsd - stakeUsd) / stakeUsd) * 100 : 0;
  const holdReturnPct =
    stakeUsd > 0 ? ((finalHoldUsd - stakeUsd) / stakeUsd) * 100 : 0;
  const diffVsHoldUsd = finalUserUsd - finalHoldUsd;
  const tradesCount = actions.length;

  let nerveHeadline: string;
  let nerveTakeaway: string;

  if (tradesCount === 0) {
    if (Math.abs(worstDipPct) >= 20) {
      nerveHeadline = `Steady hands through a ${worstDipPct.toFixed(0)}% dip`;
      nerveTakeaway = `You stayed invested the whole way without panic-selling, ending at $${finalUserUsd.toFixed(2)} on your pretend $${stakeUsd}.`;
    } else {
      nerveHeadline = "Calm buy-and-hold run";
      nerveTakeaway = `You held from start to finish and ended at $${finalUserUsd.toFixed(2)} (${userReturnPct >= 0 ? "+" : ""}${userReturnPct.toFixed(1)}%).`;
    }
  } else if (diffVsHoldUsd >= 1) {
    nerveHeadline = `Active timing beat holding by +$${diffVsHoldUsd.toFixed(2)}`;
    nerveTakeaway = `Your ${tradesCount} move${tradesCount === 1 ? "" : "s"} protected your pretend $${stakeUsd} better than sitting still ($${finalUserUsd.toFixed(2)} vs $${finalHoldUsd.toFixed(2)}).`;
  } else if (diffVsHoldUsd <= -1) {
    nerveHeadline = `Simply holding beat trading by $${Math.abs(diffVsHoldUsd).toFixed(2)}`;
    nerveTakeaway = `Stepping out during a swing cost $${Math.abs(diffVsHoldUsd).toFixed(2)} compared to holding ($${finalHoldUsd.toFixed(2)}). Practicing with pretend money first makes real dips much less stressful.`;
  } else {
    nerveHeadline = "Right on par with buy-and-hold";
    nerveTakeaway = `You finished at $${finalUserUsd.toFixed(2)}, nearly identical to holding ($${finalHoldUsd.toFixed(2)}).`;
  }

  const veraRecapScript = `Here is your practice recap for ${coinName} (${symbol}). Starting with ${stakeUsd} dollars of pretend money, you finished at ${finalUserUsd.toFixed(2)} dollars, which is ${userReturnPct >= 0 ? "up" : "down"} ${Math.abs(userReturnPct).toFixed(1)} percent. If you had simply held the entire time, you would have ended at ${finalHoldUsd.toFixed(2)} dollars. Along the way, your biggest temporary dip was ${Math.abs(worstDipPct).toFixed(1)} percent. ${nerveTakeaway}`;

  return {
    stakeUsd,
    finalUserUsd,
    userReturnPct,
    finalHoldUsd,
    holdReturnPct,
    diffVsHoldUsd,
    worstDipPct,
    tradesCount,
    nerveHeadline,
    nerveTakeaway,
    veraRecapScript,
  };
}
