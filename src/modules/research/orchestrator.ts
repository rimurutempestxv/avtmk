import crypto from "node:crypto";
import Decimal from "decimal.js";
import { getServerEnv } from "@/src/config/env";
import {
  fetchCmcGlobalMetrics,
  fetchCmcHistoricalQuotes,
  fetchCmcLatestQuotes,
  type CmcCallContext,
  type CmcCallMeta,
} from "@/src/integrations/cmc/client";
import {
  runGeminiToolLoop,
  synthesizeGroundedReportWithGemini,
} from "@/src/integrations/gemini/client";
import {
  calculateMarketCapChange,
  calculatePercentageReturn,
  calculateVolumeChange,
  calculateVolumeRatio,
  calculateZScore,
} from "@/src/modules/analytics/calculations";
import { searchAssets } from "@/src/modules/assets/resolver";
import { validateFindingsAgainstEvidence } from "@/src/modules/evidence/validator";
import { compareAssetsByIds } from "@/src/modules/market/compare";
import {
  findResearchByIdempotencyKey,
  persistResearchReport,
} from "@/src/modules/research/store";
import {
  getVeraIntelligence,
  type VeraIntelligenceSnapshot,
} from "@/src/modules/vera/engine";
import { AppError } from "@/src/shared/errors";
import { logger } from "@/src/shared/logger";
import type {
  AssetIdentity,
  AssetQuote,
  CalculationResult,
  ComparisonReport,
  DataMode,
  EvidenceRecordDTO,
  GlobalMarketSnapshot,
  ResearchFindingOutput,
  ResearchJobStage,
  ResearchReportResponse,
  StageTransition,
} from "@/src/shared/types";

const KNOWN_ASSET_ALIASES: Array<{ pattern: RegExp; query: string }> = [
  { pattern: /\b(bitcoin|btc)\b/i, query: "Bitcoin" },
  { pattern: /\b(ethereum|ether|eth)\b/i, query: "Ethereum" },
  { pattern: /\b(solana|sol)\b/i, query: "Solana" },
  { pattern: /\b(binance\s*coin|bnb)\b/i, query: "BNB" },
  { pattern: /\b(ripple|xrp)\b/i, query: "XRP" },
  { pattern: /\b(cardano|ada)\b/i, query: "Cardano" },
  { pattern: /\b(chainlink|link)\b/i, query: "Chainlink" },
  { pattern: /\b(avalanche|avax)\b/i, query: "Avalanche" },
  { pattern: /\b(uniswap|uni)\b/i, query: "Uniswap" },
  { pattern: /\b(sui)\b/i, query: "SUI" },
  { pattern: /\b(hyperliquid|hype)\b/i, query: "HYPE" },
];

function extractPeriodDays(question: string, maxDays: number): number {
  const daysMatch = question.match(/\b(\d{1,3})\s*(?:-|\s)?(?:days?|d)\b/i);
  if (daysMatch?.[1]) {
    return Math.min(Math.max(Number(daysMatch[1]), 2), maxDays);
  }
  const weeksMatch = question.match(/\b(\d{1,2})\s*(?:-|\s)?weeks?\b/i);
  if (weeksMatch?.[1]) {
    return Math.min(Math.max(Number(weeksMatch[1]) * 7, 2), maxDays);
  }
  const monthsMatch = question.match(/\b(\d{1,2})\s*(?:-|\s)?months?\b/i);
  if (monthsMatch?.[1]) {
    return Math.min(Math.max(Number(monthsMatch[1]) * 30, 2), maxDays);
  }
  if (/\b(1\s*year|ytd|annual|12\s*months?|365)\b/i.test(question)) {
    return Math.min(365, maxDays);
  }
  if (/\b(quarter|90d)\b/i.test(question)) {
    return Math.min(90, maxDays);
  }
  return 30;
}

function extractCandidateAssetQueries(question: string): string[] {
  const found: string[] = [];
  for (const alias of KNOWN_ASSET_ALIASES) {
    if (alias.pattern.test(question) && !found.includes(alias.query)) {
      found.push(alias.query);
    }
  }

  // Also check explicit uppercase tickers like "$BTC" or standalone 3-5 letter tokens after keywords
  const dollarTickers = question.match(/\$([A-Za-z]{2,6})\b/g) ?? [];
  for (const dt of dollarTickers) {
    const clean = dt.slice(1).toUpperCase();
    if (!found.some((f) => f.toUpperCase() === clean)) {
      found.push(clean);
    }
  }

  return found;
}

function formatUsd(val: string | null): string {
  if (!val) return "N/A";
  const d = new Decimal(val);
  if (d.gte(1_000_000_000_000)) {
    return `$${d.div(1_000_000_000_000).toFixed(2)}T`;
  }
  if (d.gte(1_000_000_000)) {
    return `$${d.div(1_000_000_000).toFixed(2)}B`;
  }
  if (d.gte(1_000_000)) {
    return `$${d.div(1_000_000).toFixed(2)}M`;
  }
  if (d.gte(10)) {
    return `$${d.toFixed(2)}`;
  }
  return `$${d.toFixed(4)}`;
}

export interface RunResearchInput {
  question: string;
  assetCmcIds?: number[];
  periodDays?: number;
  idempotencyKey?: string;
  userId?: string | null;
}

export async function runResearchJob(
  input: RunResearchInput
): Promise<ResearchReportResponse> {
  const env = getServerEnv();
  const question = input.question.trim();

  if (!question || question.length < 3) {
    throw new AppError({
      code: "VALIDATION_ERROR",
      message: "Please enter a clear crypto market research question.",
    });
  }

  if (input.idempotencyKey) {
    const existing = await findResearchByIdempotencyKey(input.idempotencyKey);
    if (existing) {
      return existing;
    }
  }

  const researchId = `rpt_${crypto.randomBytes(6).toString("hex")}`;
  const stageHistory: StageTransition[] = [];
  const pushStage = (stage: ResearchJobStage, detail?: string) => {
    stageHistory.push({ stage, at: new Date().toISOString(), detail });
  };

  pushStage("QUEUED", "Research job accepted.");

  const callCounter = { count: 0, max: env.MAX_CMC_CALLS_PER_RESEARCH };
  const cmcCtx: CmcCallContext = { researchJobId: researchId, callCounter };

  const evidence: EvidenceRecordDTO[] = [];
  const calculations: CalculationResult[] = [];
  const limitations: string[] = [];
  const resolvedAssets: AssetIdentity[] = [];
  const quotesByAsset = new Map<number, AssetQuote>();
  let globalSnapshot: GlobalMarketSnapshot | null = null;
  let comparison: ComparisonReport | null = null;
  let veraSnapshot: VeraIntelligenceSnapshot | null = null;
  let veraEvidenceId: string | null = null;
  let dataMode: DataMode = "LIVE";

  let evSeq = 1;
  let calcSeq = 1;

  const recordEvidence = (params: {
    meta: CmcCallMeta;
    assetCmcId: number | null;
    snapshot: unknown;
    qualityNotes?: string | null;
  }): EvidenceRecordDTO => {
    const id = `ev_${researchId.slice(-6)}_${String(evSeq++).padStart(3, "0")}`;
    if (params.meta.dataMode === "DEMO_FIXTURE") {
      dataMode = "DEMO_FIXTURE";
    }
    const ev: EvidenceRecordDTO = {
      id,
      researchJobId: researchId,
      source: "coinmarketcap",
      endpoint: params.meta.endpoint,
      assetCmcId: params.assetCmcId,
      requestParams: params.meta.requestParams,
      dataSnapshot: params.snapshot,
      retrievedAt: params.meta.retrievedAt,
      sourceTimestamp: params.meta.sourceTimestamp,
      classification: "VERIFIED",
      validationStatus: "VALID",
      qualityNotes:
        params.meta.dataMode === "DEMO_FIXTURE"
          ? `DEMO_FIXTURE: ${params.qualityNotes ?? "Deterministic fixture data used because CMC_API_KEY is not configured."}`
          : params.qualityNotes ?? null,
      dataMode: params.meta.dataMode,
    };
    evidence.push(ev);
    return ev;
  };

  const addCalculation = (calc: CalculationResult): CalculationResult => {
    const withId: CalculationResult = {
      ...calc,
      id: `calc_${researchId.slice(-6)}_${String(calcSeq++).padStart(3, "0")}`,
    };
    calculations.push(withId);
    return withId;
  };

  const periodDays = Math.min(
    Math.max(
      input.periodDays ?? extractPeriodDays(question, env.MAX_RESEARCH_PERIOD_DAYS),
      2
    ),
    env.MAX_RESEARCH_PERIOD_DAYS
  );

  // 1. PLANNING
  pushStage("PLANNING", "Classifying research intent and selecting approved tools.");

  // Try Gemini tool-calling loop when GEMINI_API_KEY is configured
  const toolLoop = await runGeminiToolLoop({
    question,
    researchJobId: researchId,
    executeTool: async (toolName, args) => {
      switch (toolName) {
        case "search_assets": {
          const q = String(args.query ?? "");
          const res = await searchAssets(q, { limit: 5, ctx: cmcCtx });
          const ev = recordEvidence({
            meta: res.meta,
            assetCmcId: res.candidates[0]?.cmcId ?? null,
            snapshot: res.candidates.slice(0, 5),
          });
          if (res.ambiguous) {
            limitations.push(
              `Symbol "${q}" matched ${res.exactSymbolMatches} assets (${res.candidates
                .slice(0, 3)
                .map((c) => `${c.name} [CMC #${c.cmcId}]`)
                .join(", ")}). Selected top-ranked candidate ${res.candidates[0]?.name} (CMC ID ${res.candidates[0]?.cmcId}); specify a CMC ID if you meant another token.`
            );
          }
          if (
            res.candidates[0] &&
            !resolvedAssets.some((a) => a.cmcId === res.candidates[0]!.cmcId)
          ) {
            resolvedAssets.push(res.candidates[0]!);
          }
          return {
            evidenceId: ev.id,
            ambiguous: res.ambiguous,
            candidates: res.candidates.slice(0, 5),
          };
        }
        case "get_asset_quote": {
          const cmcId = Number(args.cmcId);
          const res = await fetchCmcLatestQuotes([cmcId], cmcCtx);
          const quote = res.data[0];
          const ev = recordEvidence({
            meta: res.meta,
            assetCmcId: cmcId,
            snapshot: quote ?? null,
          });
          if (quote) quotesByAsset.set(cmcId, quote);
          return { evidenceId: ev.id, quote: quote ?? null };
        }
        case "get_global_market": {
          const res = await fetchCmcGlobalMetrics(cmcCtx);
          globalSnapshot = res.data;
          const ev = recordEvidence({
            meta: res.meta,
            assetCmcId: null,
            snapshot: res.data,
          });
          return { evidenceId: ev.id, global: res.data };
        }
        case "get_historical_quotes":
        case "calculate_performance":
        case "analyze_volume": {
          const cmcId = Number(args.cmcId);
          const days = Math.min(
            Math.max(Number(args.days ?? args.periodDays ?? periodDays), 2),
            env.MAX_RESEARCH_PERIOD_DAYS
          );
          const hist = await fetchCmcHistoricalQuotes(
            { cmcId, days, interval: "daily" },
            cmcCtx
          );
          const ev = recordEvidence({
            meta: hist.meta,
            assetCmcId: cmcId,
            snapshot: {
              observationCount: hist.data.length,
              first: hist.data[0] ?? null,
              last: hist.data.at(-1) ?? null,
            },
          });
          return {
            evidenceId: ev.id,
            observationCount: hist.data.length,
            start: hist.data[0] ?? null,
            end: hist.data.at(-1) ?? null,
          };
        }
        case "compare_assets": {
          const ids = Array.isArray(args.cmcIds)
            ? args.cmcIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)
            : [];
          const days = Math.min(
            Math.max(Number(args.periodDays ?? periodDays), 2),
            env.MAX_RESEARCH_PERIOD_DAYS
          );
          if (ids.length >= 2) {
            comparison = await compareAssetsByIds(
              { cmcIds: ids.slice(0, env.MAX_RESEARCH_ASSETS), periodDays: days },
              cmcCtx
            );
            return {
              periodStart: comparison.periodStart,
              periodEnd: comparison.periodEnd,
              assets: comparison.assets.map((a) => `${a.symbol} (${a.cmcId})`),
            };
          }
          return { error: "Need at least 2 valid CMC IDs to compare." };
        }
        case "get_vera_intelligence": {
          if (!veraSnapshot) {
            veraSnapshot = await getVeraIntelligence(cmcCtx);
            const ev = recordEvidence({
              meta: veraSnapshot.meta.listings,
              assetCmcId: null,
              snapshot: {
                engine: "VERA",
                marketRegime: veraSnapshot.marketRegime,
                topSectors: veraSnapshot.sectors.slice(0, 5).map((s) => ({
                  name: s.name,
                  compositeScore: s.compositeScore,
                  regime: s.regime,
                  breadth24hPct: s.metrics.breadth24hPct,
                  relativeVsBtc24hPp: s.metrics.relativeVsBtc24hPp,
                })),
                accumulationTop3: veraSnapshot.accumulationSignals.slice(0, 3),
                outperformersTop3: veraSnapshot.sectorOutperformers.slice(0, 3),
                abnormalMcVolTop3: veraSnapshot.abnormalMcVol.slice(0, 3),
                weakeningTop3: veraSnapshot.weakeningSignals.slice(0, 3),
                topOpportunities3: veraSnapshot.topOpportunities.slice(0, 3),
              },
            });
            veraEvidenceId = ev.id;
          }
          return {
            evidenceId: veraEvidenceId,
            marketRegime: veraSnapshot.marketRegime,
            fearAndGreed: veraSnapshot.fearAndGreed
              ? {
                  value: veraSnapshot.fearAndGreed.value,
                  classification: veraSnapshot.fearAndGreed.classification,
                  updatedAt: veraSnapshot.fearAndGreed.updatedAt,
                }
              : null,
            cmcCategories: (veraSnapshot.cmcCategories ?? []).slice(0, 8).map((c) => ({
              title: c.title,
              marketCapUsd: c.marketCapUsd,
              marketCapChange24h: c.marketCapChange24h,
              volumeChange24h: c.volumeChange24h,
              numTokens: c.numTokens,
            })),
            mostVisitedCoins: (veraSnapshot.trendingRadar?.mostVisited ?? [])
              .slice(0, 6)
              .map((a) => ({
                name: a.name,
                symbol: a.symbol,
                priceUsd: a.priceUsd,
                percentChange24h: a.percentChange24h,
              })),
            trendingCoins: (veraSnapshot.trendingRadar?.trendingLatest ?? [])
              .slice(0, 6)
              .map((a) => ({
                name: a.name,
                symbol: a.symbol,
                priceUsd: a.priceUsd,
                percentChange24h: a.percentChange24h,
              })),
            sectors: veraSnapshot.sectors.map((s) => ({
              name: s.name,
              score: s.compositeScore,
              regime: s.regime,
              regimeExplanation: s.regimeExplanation,
              metrics: s.metrics,
              factors: s.factors,
            })),
            accumulationSignals: veraSnapshot.accumulationSignals.slice(0, 4),
            sectorOutperformers: veraSnapshot.sectorOutperformers.slice(0, 4),
            abnormalMcVol: veraSnapshot.abnormalMcVol.slice(0, 4),
            weakeningSignals: veraSnapshot.weakeningSignals.slice(0, 4),
            topOpportunities: veraSnapshot.topOpportunities.slice(0, 4),
          };
        }
        default:
          return { error: "Unsupported tool." };
      }
    },
  });

  for (const note of toolLoop.notes) {
    limitations.push(note);
  }

  // 2. RETRIEVING & NORMALIZING (Guarantee deterministic asset resolution & required backend data)
  pushStage("RETRIEVING", "Retrieving and normalising CoinMarketCap data.");

  if (input.assetCmcIds?.length) {
    for (const id of input.assetCmcIds.slice(0, env.MAX_RESEARCH_ASSETS)) {
      if (!resolvedAssets.some((a) => a.cmcId === id)) {
        const res = await searchAssets(String(id), { limit: 1, ctx: cmcCtx });
        if (res.candidates[0]) {
          resolvedAssets.push(res.candidates[0]);
        }
      }
    }
  }

  if (resolvedAssets.length === 0) {
    const queries = extractCandidateAssetQueries(question);
    for (const q of queries.slice(0, env.MAX_RESEARCH_ASSETS)) {
      const res = await searchAssets(q, { limit: 5, ctx: cmcCtx });
      if (res.candidates.length > 0) {
        const top = res.candidates[0]!;
        if (!resolvedAssets.some((a) => a.cmcId === top.cmcId)) {
          resolvedAssets.push(top);
        }
        if (res.ambiguous) {
          limitations.push(
            `Ticker "${q}" matched ${res.exactSymbolMatches} assets (${res.candidates
              .slice(0, 3)
              .map((c) => `${c.name} [CMC #${c.cmcId}]`)
              .join(", ")}). Resolved to top-ranked ${top.name} (CMC ID ${top.cmcId}); pass an explicit CMC ID to inspect another token.`
          );
        }
      }
    }
  }

  const wantsVeraIntelligence =
    /\b(vera|sector|sectors|narrative|narratives|accumulat|capital|rotation|breadth|outperform|abnormal|weakening|opportunit|rising\s+volume|market\s+behavio|attracting\s+attention)\b/i.test(
      question
    );

  if (wantsVeraIntelligence && !veraSnapshot) {
    veraSnapshot = await getVeraIntelligence(cmcCtx);
    const ev = recordEvidence({
      meta: veraSnapshot.meta.listings,
      assetCmcId: null,
      snapshot: {
        engine: "VERA",
        marketRegime: veraSnapshot.marketRegime,
        topSectors: veraSnapshot.sectors.slice(0, 5),
        accumulationTop3: veraSnapshot.accumulationSignals.slice(0, 3),
        outperformersTop3: veraSnapshot.sectorOutperformers.slice(0, 3),
        abnormalMcVolTop3: veraSnapshot.abnormalMcVol.slice(0, 3),
        weakeningTop3: veraSnapshot.weakeningSignals.slice(0, 3),
        topOpportunities3: veraSnapshot.topOpportunities.slice(0, 3),
      },
    });
    veraEvidenceId = ev.id;
  }

  // Always retrieve global context if user asked about market overview or no specific assets found
  const wantsMarketOverview =
    resolvedAssets.length === 0 ||
    /\b(market|dominance|overview|global|crypto\s+market)\b/i.test(question);

  if (wantsMarketOverview && !globalSnapshot) {
    const globalRes = await fetchCmcGlobalMetrics(cmcCtx);
    globalSnapshot = globalRes.data;
    recordEvidence({
      meta: globalRes.meta,
      assetCmcId: null,
      snapshot: globalRes.data,
    });
  }

  // Fetch latest quotes for resolved assets
  if (resolvedAssets.length > 0) {
    const missingQuoteIds = resolvedAssets
      .map((a) => a.cmcId)
      .filter((id) => !quotesByAsset.has(id));
    if (missingQuoteIds.length > 0) {
      const qRes = await fetchCmcLatestQuotes(missingQuoteIds, cmcCtx);
      for (const q of qRes.data) {
        quotesByAsset.set(q.cmcId, q);
        recordEvidence({
          meta: qRes.meta,
          assetCmcId: q.cmcId,
          snapshot: q,
        });
      }
    }
  }

  pushStage("NORMALIZING", "Aligned decimal strings and preserved timestamps.");

  // 3. CALCULATING (Backend decimal.js arithmetic, authoritative!)
  pushStage("CALCULATING", "Computing deterministic returns and statistical checks.");

  const baselineFindings: ResearchFindingOutput[] = [];
  let periodStart: string | null = null;
  let periodEnd: string | null = null;

  if (resolvedAssets.length >= 2) {
    if (!comparison) {
      comparison = await compareAssetsByIds(
        {
          cmcIds: resolvedAssets.map((a) => a.cmcId),
          periodDays,
        },
        cmcCtx
      );
    }

    periodStart = comparison.periodStart;
    periodEnd = comparison.periodEnd;

    // Register comparison evidence records
    const histEvidenceIdByAsset = new Map<number, string>();
    for (const evItem of comparison.evidence) {
      const registered = recordEvidence({
        meta: {
          endpoint: evItem.endpoint,
          requestParams: { id: evItem.assetCmcId, periodDays },
          retrievedAt: evItem.retrievedAt,
          sourceTimestamp: evItem.sourceTimestamp,
          credits: null,
          cacheHit: false,
          dataMode: evItem.dataMode,
        },
        assetCmcId: evItem.assetCmcId,
        snapshot: comparison.metrics.find((m) => m.cmcId === evItem.assetCmcId) ?? null,
      });
      if (evItem.assetCmcId !== null) {
        histEvidenceIdByAsset.set(evItem.assetCmcId, registered.id);
      }
    }

    for (const lim of comparison.limitations) {
      if (!limitations.includes(lim)) limitations.push(lim);
    }

    // Store calculations & deterministic findings per asset
    for (const row of comparison.metrics) {
      const realEvId = histEvidenceIdByAsset.get(row.cmcId);
      const evIds = realEvId ? [realEvId] : [];

      const retCalc = addCalculation({ ...row.returnPct, evidenceIds: evIds });
      const mcCalc = addCalculation({
        ...row.marketCapChangePct,
        evidenceIds: evIds,
      });
      const volRatioCalc = addCalculation({
        ...row.volumeRatio,
        evidenceIds: evIds,
      });
      const zCalc = addCalculation({
        ...row.volumeZScore,
        evidenceIds: evIds,
      });

      baselineFindings.push({
        id: `f_${String(baselineFindings.length + 1).padStart(3, "0")}`,
        statement:
          retCalc.status === "VERIFIED" && retCalc.value !== null
            ? `${row.name} (${row.symbol}, CMC #${row.cmcId}) returned ${retCalc.value}% in USD over the aligned ${periodDays}-day window (${formatUsd(row.startPriceUsd)} to ${formatUsd(row.endPriceUsd)}).`
            : `${row.name} (${row.symbol}) return could not be verified for the ${periodDays}-day window.`,
        classification: retCalc.status === "VERIFIED" ? "VERIFIED" : "UNAVAILABLE",
        calculationId: retCalc.id,
        evidenceIds: evIds,
        limitations: retCalc.limitation,
      });

      if (mcCalc.status === "VERIFIED" && mcCalc.value !== null) {
        baselineFindings.push({
          id: `f_${String(baselineFindings.length + 1).padStart(3, "0")}`,
          statement: `${row.symbol} market capitalization changed by ${mcCalc.value}% over the same aligned window.`,
          classification: "VERIFIED",
          calculationId: mcCalc.id,
          evidenceIds: evIds,
        });
      }

      if (zCalc.status === "VERIFIED" && zCalc.value !== null) {
        const zAbs = Math.abs(Number(zCalc.value));
        if (zAbs >= 2.0) {
          baselineFindings.push({
            id: `f_${String(baselineFindings.length + 1).padStart(3, "0")}`,
            statement: `Statistical volume risk signal on ${row.symbol}: latest daily volume z-score is ${zCalc.value} sigma (volume ratio ${volRatioCalc.value ?? "N/A"}x vs ${periodDays}-day daily baseline; threshold |z| >= 2.0). This flags unusual volume dispersion only and is not proof of manipulation or causation.`,
            classification: "RISK_SIGNAL",
            calculationId: zCalc.id,
            evidenceIds: evIds,
            limitations: `Lookback: ${periodDays} daily observations; threshold: |z| >= 2.0.`,
          });
        }
      }
    }

    // Relative performance findings
    for (const rel of comparison.relativePerformance) {
      const evIds = comparison.metrics
        .map((m) => histEvidenceIdByAsset.get(m.cmcId))
        .filter((x): x is string => Boolean(x));
      const relCalc = addCalculation({ ...rel.result, evidenceIds: evIds });
      if (relCalc.status === "VERIFIED" && relCalc.value !== null) {
        const valNum = Number(relCalc.value);
        const leader = valNum >= 0 ? rel.assetASymbol : rel.assetBSymbol;
        const laggard = valNum >= 0 ? rel.assetBSymbol : rel.assetASymbol;
        baselineFindings.push({
          id: `f_${String(baselineFindings.length + 1).padStart(3, "0")}`,
          statement: `${leader} outperformed ${laggard} by ${Math.abs(valNum).toFixed(2)} percentage points (relative performance ${relCalc.value} pp) over the aligned window.`,
          classification: "VERIFIED",
          calculationId: relCalc.id,
          evidenceIds: evIds,
        });
      }
    }
  } else if (resolvedAssets.length === 1) {
    const asset = resolvedAssets[0]!;
    const quote = quotesByAsset.get(asset.cmcId);
    const quoteEv = evidence.find(
      (e) => e.assetCmcId === asset.cmcId && e.endpoint.includes("quotes/latest")
    );

    if (quote && quoteEv) {
      baselineFindings.push({
        id: `f_${String(baselineFindings.length + 1).padStart(3, "0")}`,
        statement: `${asset.name} (${asset.symbol}, CMC #${asset.cmcId}) latest price is ${formatUsd(quote.priceUsd)} USD with a market cap of ${formatUsd(quote.marketCapUsd)} and 24h volume of ${formatUsd(quote.volume24hUsd)} (source timestamp: ${quote.quoteTimestamp}).`,
        classification: "VERIFIED",
        evidenceIds: [quoteEv.id],
      });
    }

    const histRes = await fetchCmcHistoricalQuotes(
      { cmcId: asset.cmcId, days: periodDays, interval: "daily" },
      cmcCtx
    );
    const histEv = recordEvidence({
      meta: histRes.meta,
      assetCmcId: asset.cmcId,
      snapshot: {
        observationCount: histRes.data.length,
        first: histRes.data[0] ?? null,
        last: histRes.data.at(-1) ?? null,
      },
    });

    const first = histRes.data[0];
    const last = histRes.data.at(-1);
    const prev = histRes.data.length >= 2 ? histRes.data[histRes.data.length - 2] : null;

    if (first && last) {
      periodStart = first.timestamp;
      periodEnd = last.timestamp;

      const retCalc = addCalculation(
        calculatePercentageReturn({
          startPrice: first.priceUsd,
          endPrice: last.priceUsd,
          periodStart: first.timestamp,
          periodEnd: last.timestamp,
          evidenceIds: [histEv.id],
        })
      );
      retCalc.assetCmcId = asset.cmcId;
      retCalc.assetSymbol = asset.symbol;

      const mcCalc = addCalculation(
        calculateMarketCapChange({
          startMarketCap: first.marketCapUsd,
          endMarketCap: last.marketCapUsd,
          periodStart: first.timestamp,
          periodEnd: last.timestamp,
          evidenceIds: [histEv.id],
        })
      );
      mcCalc.assetCmcId = asset.cmcId;
      mcCalc.assetSymbol = asset.symbol;

      const volChangeCalc = addCalculation(
        calculateVolumeChange({
          previousVolume: prev?.volume24hUsd,
          currentVolume: last.volume24hUsd,
          periodStart: prev?.timestamp ?? first.timestamp,
          periodEnd: last.timestamp,
          evidenceIds: [histEv.id],
        })
      );
      volChangeCalc.assetCmcId = asset.cmcId;
      volChangeCalc.assetSymbol = asset.symbol;

      const volRatioCalc = addCalculation(
        calculateVolumeRatio({
          currentVolume: last.volume24hUsd,
          historicalVolumes: histRes.data.slice(0, -1).map((p) => p.volume24hUsd),
          periodStart: first.timestamp,
          periodEnd: last.timestamp,
          evidenceIds: [histEv.id],
        })
      );
      volRatioCalc.assetCmcId = asset.cmcId;
      volRatioCalc.assetSymbol = asset.symbol;

      const zCalc = addCalculation(
        calculateZScore({
          observation: last.volume24hUsd,
          baseline: histRes.data.slice(0, -1).map((p) => p.volume24hUsd),
          periodStart: first.timestamp,
          periodEnd: last.timestamp,
          evidenceIds: [histEv.id],
        })
      );
      zCalc.assetCmcId = asset.cmcId;
      zCalc.assetSymbol = asset.symbol;

      baselineFindings.push({
        id: `f_${String(baselineFindings.length + 1).padStart(3, "0")}`,
        statement:
          retCalc.status === "VERIFIED" && retCalc.value !== null
            ? `Over the last ${periodDays} days (${first.timestamp.slice(0, 10)} to ${last.timestamp.slice(0, 10)}), ${asset.symbol} returned ${retCalc.value}% in USD (${formatUsd(first.priceUsd)} to ${formatUsd(last.priceUsd)}).`
            : `${asset.symbol} ${periodDays}-day return is unavailable due to missing historical price observations.`,
        classification: retCalc.status === "VERIFIED" ? "VERIFIED" : "UNAVAILABLE",
        calculationId: retCalc.id,
        evidenceIds: [histEv.id],
        limitations: retCalc.limitation,
      });

      if (volRatioCalc.status === "VERIFIED" && volRatioCalc.value !== null) {
        baselineFindings.push({
          id: `f_${String(baselineFindings.length + 1).padStart(3, "0")}`,
          statement: `Latest daily volume for ${asset.symbol} is ${volRatioCalc.value}x its ${periodDays}-day historical daily mean (day-over-day volume change: ${volChangeCalc.value ?? "N/A"}%).`,
          classification: "VERIFIED",
          calculationId: volRatioCalc.id,
          evidenceIds: [histEv.id],
        });
      }

      if (zCalc.status === "VERIFIED" && zCalc.value !== null && Math.abs(Number(zCalc.value)) >= 2.0) {
        baselineFindings.push({
          id: `f_${String(baselineFindings.length + 1).padStart(3, "0")}`,
          statement: `Statistical volume anomaly (risk signal): ${asset.symbol} latest daily volume z-score is ${zCalc.value} sigma against the ${periodDays}-day baseline (|z| >= 2.0). This does not establish causation or manipulation.`,
          classification: "RISK_SIGNAL",
          calculationId: zCalc.id,
          evidenceIds: [histEv.id],
        });
      }
    }
  }

  if (veraSnapshot && veraEvidenceId) {
    const topSec = veraSnapshot.sectors[0];
    if (topSec) {
      baselineFindings.push({
        id: `f_${String(baselineFindings.length + 1).padStart(3, "0")}`,
        statement: `VERA Sector Rotation: ${topSec.name} leads with a 7-factor score of ${topSec.compositeScore}/100 (${topSec.regime.replace("_", " ")}). ${topSec.regimeExplanation}`,
        classification: "VERIFIED",
        evidenceIds: [veraEvidenceId],
      });
    }

    const narrowSec = veraSnapshot.sectors.find(
      (s) => s.regime === "NARROW_LEADER"
    );
    if (narrowSec) {
      baselineFindings.push({
        id: `f_${String(baselineFindings.length + 1).padStart(3, "0")}`,
        statement: `VERA Breadth Warning (risk signal): ${narrowSec.regimeExplanation}`,
        classification: "RISK_SIGNAL",
        evidenceIds: [veraEvidenceId],
      });
    }

    const topAccum = veraSnapshot.accumulationSignals[0];
    if (topAccum) {
      baselineFindings.push({
        id: `f_${String(baselineFindings.length + 1).padStart(3, "0")}`,
        statement: `VERA Accumulation-Like Signal: ${topAccum.headline}. ${topAccum.whyAttractingAttention}`,
        classification: "ESTIMATED",
        evidenceIds: [veraEvidenceId],
        limitations: topAccum.caveat,
      });
    }

    const topOut = veraSnapshot.sectorOutperformers[0];
    if (topOut) {
      baselineFindings.push({
        id: `f_${String(baselineFindings.length + 1).padStart(3, "0")}`,
        statement: `VERA Sector Outperformer: ${topOut.headline} (${topOut.supportingMetrics.join(" · ")}).`,
        classification: "VERIFIED",
        evidenceIds: [veraEvidenceId],
      });
    }

    const topOpp = veraSnapshot.topOpportunities[0];
    if (topOpp) {
      baselineFindings.push({
        id: `f_${String(baselineFindings.length + 1).padStart(3, "0")}`,
        statement: `VERA Highest-Evidence Opportunity: ${topOpp.headline}. ${topOpp.whyAttractingAttention}`,
        classification: "VERIFIED",
        evidenceIds: [veraEvidenceId],
        limitations: topOpp.caveat,
      });
    }

    const topWeak = veraSnapshot.weakeningSignals[0];
    if (topWeak) {
      baselineFindings.push({
        id: `f_${String(baselineFindings.length + 1).padStart(3, "0")}`,
        statement: `VERA Weakening Condition: ${topWeak.headline}. ${topWeak.whyAttractingAttention}`,
        classification: "RISK_SIGNAL",
        evidenceIds: [veraEvidenceId],
      });
    }

    for (const lim of veraSnapshot.limitations) {
      if (!limitations.includes(lim)) limitations.push(lim);
    }
  }

  if (globalSnapshot) {
    const globalEv = evidence.find((e) => e.endpoint.includes("global-metrics"));
    if (globalEv) {
      baselineFindings.push({
        id: `f_${String(baselineFindings.length + 1).padStart(3, "0")}`,
        statement: `Global crypto market cap stands at ${formatUsd(globalSnapshot.totalMarketCapUsd)} USD with 24h volume of ${formatUsd(globalSnapshot.totalVolume24hUsd)}, BTC dominance at ${globalSnapshot.btcDominance?.toFixed(2) ?? "N/A"}%, and ETH dominance at ${globalSnapshot.ethDominance?.toFixed(2) ?? "N/A"}%.`,
        classification: "VERIFIED",
        evidenceIds: [globalEv.id],
      });
    }
  }

  const effectiveDataMode: DataMode = evidence.some(
    (e) => e.dataMode === "DEMO_FIXTURE"
  )
    ? "DEMO_FIXTURE"
    : dataMode;

  if (effectiveDataMode === "DEMO_FIXTURE") {
    const note =
      "Demo Fixture Mode is active because CMC_API_KEY is not configured. Figures come from deterministic fixture data, not live CoinMarketCap quotes.";
    if (!limitations.includes(note)) limitations.push(note);
  }

  // 4. GENERATING_REPORT (Gemini explains validated backend findings; fallback synthesizer if key absent)
  pushStage("GENERATING_REPORT", "Synthesizing grounded explanation from backend findings.");

  const geminiResult = await synthesizeGroundedReportWithGemini({
    question,
    researchJobId: researchId,
    evidence,
    calculations,
    baselineFindings,
    limitations,
  });

  const candidateFindings =
    geminiResult.output && geminiResult.output.findings.length > 0
      ? geminiResult.output.findings
      : baselineFindings;

  // 5. VALIDATING (Strict backend evidence gate!)
  pushStage("VALIDATING", "Validating every finding against backend evidence and calculations.");

  const validation = validateFindingsAgainstEvidence({
    findings: candidateFindings,
    evidence,
    calculations,
  });

  // If Gemini synthesis dropped or failed validation for everything, fall back to verified backend findings
  const finalFindings =
    validation.validatedFindings.length > 0
      ? validation.validatedFindings
      : validateFindingsAgainstEvidence({
          findings: baselineFindings,
          evidence,
          calculations,
        }).validatedFindings;

  for (const note of validation.validationNotes) {
    if (!limitations.includes(note)) limitations.push(note);
  }
  if (geminiResult.output?.limitations) {
    for (const lim of geminiResult.output.limitations) {
      if (lim && !limitations.includes(lim)) limitations.push(lim);
    }
  }

  // Deterministic fallback summary when Gemini isn't configured
  const fallbackExecutiveSummary = (() => {
    if (comparison && comparison.metrics.length >= 2) {
      const sorted = [...comparison.metrics]
        .filter((m) => m.returnPct.value !== null)
        .sort((a, b) => Number(b.returnPct.value) - Number(a.returnPct.value));
      const top = sorted[0];
      const bottom = sorted.at(-1);
      if (top && bottom && top.cmcId !== bottom.cmcId) {
        return `Over the aligned ${periodDays}-day USD window, ${top.name} (${top.symbol}) led with a verified return of ${top.returnPct.value}%, outperforming ${bottom.name} (${bottom.symbol}) at ${bottom.returnPct.value}%. All returns and comparisons were computed deterministically in backend code from timestamped observations.`;
      }
    }
    if (resolvedAssets.length === 1) {
      const a = resolvedAssets[0]!;
      const q = quotesByAsset.get(a.cmcId);
      const ret = calculations.find((c) => c.metric === "percentage_return");
      return `${a.name} (${a.symbol}, CMC #${a.cmcId}) currently trades at ${formatUsd(q?.priceUsd ?? null)} USD${ret?.value ? ` with a verified ${periodDays}-day return of ${ret.value}%` : ""}. Inspect the Evidence Ledger below for exact source endpoints, timestamps, and calculation formulas.`;
    }
    if (veraSnapshot && veraEvidenceId) {
    const topSec = veraSnapshot.sectors[0];
    if (topSec) {
      baselineFindings.push({
        id: `f_${String(baselineFindings.length + 1).padStart(3, "0")}`,
        statement: `VERA Sector Rotation: ${topSec.name} leads with a 7-factor score of ${topSec.compositeScore}/100 (${topSec.regime.replace("_", " ")}). ${topSec.regimeExplanation}`,
        classification: "VERIFIED",
        evidenceIds: [veraEvidenceId],
      });
    }

    const narrowSec = veraSnapshot.sectors.find(
      (s) => s.regime === "NARROW_LEADER"
    );
    if (narrowSec) {
      baselineFindings.push({
        id: `f_${String(baselineFindings.length + 1).padStart(3, "0")}`,
        statement: `VERA Breadth Warning (risk signal): ${narrowSec.regimeExplanation}`,
        classification: "RISK_SIGNAL",
        evidenceIds: [veraEvidenceId],
      });
    }

    const topAccum = veraSnapshot.accumulationSignals[0];
    if (topAccum) {
      baselineFindings.push({
        id: `f_${String(baselineFindings.length + 1).padStart(3, "0")}`,
        statement: `VERA Accumulation-Like Signal: ${topAccum.headline}. ${topAccum.whyAttractingAttention}`,
        classification: "ESTIMATED",
        evidenceIds: [veraEvidenceId],
        limitations: topAccum.caveat,
      });
    }

    const topOut = veraSnapshot.sectorOutperformers[0];
    if (topOut) {
      baselineFindings.push({
        id: `f_${String(baselineFindings.length + 1).padStart(3, "0")}`,
        statement: `VERA Sector Outperformer: ${topOut.headline} (${topOut.supportingMetrics.join(" · ")}).`,
        classification: "VERIFIED",
        evidenceIds: [veraEvidenceId],
      });
    }

    const topOpp = veraSnapshot.topOpportunities[0];
    if (topOpp) {
      baselineFindings.push({
        id: `f_${String(baselineFindings.length + 1).padStart(3, "0")}`,
        statement: `VERA Highest-Evidence Opportunity: ${topOpp.headline}. ${topOpp.whyAttractingAttention}`,
        classification: "VERIFIED",
        evidenceIds: [veraEvidenceId],
        limitations: topOpp.caveat,
      });
    }

    const topWeak = veraSnapshot.weakeningSignals[0];
    if (topWeak) {
      baselineFindings.push({
        id: `f_${String(baselineFindings.length + 1).padStart(3, "0")}`,
        statement: `VERA Weakening Condition: ${topWeak.headline}. ${topWeak.whyAttractingAttention}`,
        classification: "RISK_SIGNAL",
        evidenceIds: [veraEvidenceId],
      });
    }

    for (const lim of veraSnapshot.limitations) {
      if (!limitations.includes(lim)) limitations.push(lim);
    }
  }

  if (globalSnapshot) {
      return `Global cryptocurrency market capitalization is ${formatUsd(globalSnapshot.totalMarketCapUsd)} USD with BTC dominance at ${globalSnapshot.btcDominance?.toFixed(2) ?? "N/A"}% and 24h volume at ${formatUsd(globalSnapshot.totalVolume24hUsd)} USD.`;
    }
    return "Research completed with limited market data. Review the Limitations section for unavailable inputs.";
  })();

  const stripEmDash = (text: string) =>
    text.replace(/\s*—\s*/g, ", ").replace(/—/g, ",");

  const executiveSummary = stripEmDash(
    geminiResult.output?.executiveSummary || fallbackExecutiveSummary
  );

  const methodology = stripEmDash(
    geminiResult.output?.methodology ||
      `AVT matched each coin to its official CoinMarketCap record, lined up daily USD prices from ${periodStart?.slice(0, 10) ?? "latest"} to ${periodEnd?.slice(0, 10) ?? "latest"}, and calculated every price change and volume check on the backend.`
  );

  const nextQuestion = stripEmDash(
    geminiResult.output?.nextQuestion ||
      (resolvedAssets.length >= 2
        ? `Would you like to compare these coins over 90 days or add SOL to see how it stacks up?`
        : `Would you like to compare ${resolvedAssets[0]?.symbol ?? "BTC"} against ETH over the last 30 days?`)
  );

  const cleanFindings = finalFindings.map((f) => ({
    ...f,
    statement: stripEmDash(f.statement),
    limitations: f.limitations ? stripEmDash(f.limitations) : undefined,
  }));

  const cleanLimitations = limitations.map((l) => stripEmDash(l));

  const hasUnavailableFindings = finalFindings.some(
    (f) => f.classification === "UNAVAILABLE"
  );
  const finalStatus: ResearchJobStage =
    hasUnavailableFindings || finalFindings.length === 0
      ? "COMPLETED_WITH_GAPS"
      : "COMPLETED";

  pushStage(
    finalStatus,
    finalStatus === "COMPLETED"
      ? "Report validated and persisted."
      : "Report completed with disclosed data gaps."
  );

  const report: ResearchReportResponse = {
    researchId,
    status: finalStatus,
    question,
    dataMode: effectiveDataMode,
    model: geminiResult.usedGemini
      ? geminiResult.model
      : "verity-deterministic-engine",
    scope: {
      currency: "USD",
      periodDays,
      periodStart,
      periodEnd,
      assets: resolvedAssets.map((a) => ({
        cmcId: a.cmcId,
        symbol: a.symbol,
        name: a.name,
      })),
    },
    executiveSummary,
    findings: cleanFindings,
    calculations,
    evidence,
    comparison,
    methodology,
    limitations: cleanLimitations,
    nextQuestion,
    stageHistory,
    usage: {
      cmcCalls: callCounter.count,
      geminiToolCalls: toolLoop.toolCallCount,
    },
    generatedAt: new Date().toISOString(),
  };

  await persistResearchReport({
    report,
    idempotencyKey: input.idempotencyKey,
    userId: input.userId,
  });

  logger.info("Research job finished", {
    researchId,
    status: finalStatus,
    dataMode,
    findings: finalFindings.length,
    evidence: evidence.length,
    calculations: calculations.length,
  });

  return report;
}
