export type DataMode = "LIVE" | "DEMO_FIXTURE";

export type EvidenceClassification =
  | "VERIFIED"
  | "REPORTED"
  | "ESTIMATED"
  | "UNAVAILABLE"
  | "RISK_SIGNAL";

export type ResearchJobStage =
  | "QUEUED"
  | "PLANNING"
  | "RETRIEVING"
  | "NORMALIZING"
  | "CALCULATING"
  | "VALIDATING"
  | "GENERATING_REPORT"
  | "COMPLETED"
  | "COMPLETED_WITH_GAPS"
  | "FAILED";

export interface AssetIdentity {
  cmcId: number;
  name: string;
  symbol: string;
  slug: string;
  rank: number | null;
  isActive: boolean;
}

export interface AssetQuote {
  cmcId: number;
  name: string;
  symbol: string;
  slug?: string;
  rank?: number | null;
  priceUsd: string | null;
  marketCapUsd: string | null;
  volume24hUsd: string | null;
  volumeChange24h?: number | null;
  marketCapDominance?: number | null;
  percentChange1h: number | null;
  percentChange24h: number | null;
  percentChange7d: number | null;
  percentChange30d?: number | null;
  percentChange60d?: number | null;
  percentChange90d?: number | null;
  tags?: string[];
  quoteTimestamp: string;
  retrievedAt: string;
  source: "coinmarketcap";
  dataMode: DataMode;
}

export interface HistoricalQuotePoint {
  cmcId: number;
  timestamp: string;
  priceUsd: string | null;
  openUsd?: string | null;
  highUsd?: string | null;
  lowUsd?: string | null;
  closeUsd?: string | null;
  volume24hUsd: string | null;
  marketCapUsd: string | null;
  retrievedAt: string;
  source: "coinmarketcap";
  dataMode: DataMode;
}

export interface FearAndGreedPoint {
  timestamp: string;
  value: number;
  classification: string;
}

export interface FearAndGreedSnapshot {
  value: number;
  classification: string;
  updatedAt: string;
  history: FearAndGreedPoint[];
  dataMode: DataMode;
}

export interface AssetContractInfo {
  address: string;
  platform: string;
  coinSymbol?: string;
}

export interface AssetProfileInfo {
  cmcId: number;
  name: string;
  symbol: string;
  slug: string;
  category: string;
  description: string;
  logo: string | null;
  notice: string | null;
  tags: string[];
  dateLaunched: string | null;
  urls: {
    website: string[];
    twitter: string[];
    technicalDoc: string[];
    sourceCode: string[];
    explorer: string[];
    reddit: string[];
  };
  contracts: AssetContractInfo[];
  dataMode: DataMode;
}

export interface CmcCategoryItem {
  id: string;
  name: string;
  title: string;
  description: string;
  numTokens: number;
  marketCapUsd: number;
  marketCapChange24h: number;
  volume24hUsd: number;
  volumeChange24h: number;
  avgPriceChange24h: number;
}

export interface TrendingRadarPayload {
  mostVisited: AssetQuote[];
  trendingLatest: AssetQuote[];
  dataMode: DataMode;
  retrievedAt: string;
}

export interface GlobalMarketSnapshot {
  totalMarketCapUsd: string | null;
  totalVolume24hUsd: string | null;
  btcDominance: number | null;
  ethDominance: number | null;
  activeCryptocurrencies: number | null;
  totalMarketCapChange24h: number | null;
  quoteTimestamp: string;
  retrievedAt: string;
  source: "coinmarketcap";
  dataMode: DataMode;
}

export interface CalculationResult {
  id?: string;
  metric: string;
  assetCmcId?: number;
  assetSymbol?: string;
  value: string | null;
  unit: string;
  formula: string;
  inputs: Record<string, string | number>;
  periodStart: string;
  periodEnd: string;
  evidenceIds: string[];
  calculationVersion: string;
  status: "VERIFIED" | "UNAVAILABLE";
  limitation?: string;
}

export interface EvidenceRecordDTO {
  id: string;
  researchJobId: string;
  source: string;
  endpoint: string;
  assetCmcId: number | null;
  requestParams: Record<string, unknown>;
  dataSnapshot: unknown;
  retrievedAt: string;
  sourceTimestamp: string | null;
  classification: EvidenceClassification;
  validationStatus: "VALID" | "STALE" | "PARTIAL" | "INVALID";
  qualityNotes: string | null;
  dataMode: DataMode;
}

export interface ResearchFindingOutput {
  id: string;
  statement: string;
  classification: EvidenceClassification;
  calculationId?: string;
  evidenceIds: string[];
  limitations?: string;
  displayOrder?: number;
}

export interface StageTransition {
  stage: ResearchJobStage;
  at: string;
  detail?: string;
}

export interface ComparisonSeriesPoint {
  timestamp: string;
  values: Record<string, number | null>;
  pricesUsd: Record<string, string | null>;
}

export interface AssetComparisonMetricRow {
  cmcId: number;
  symbol: string;
  name: string;
  startTimestamp: string | null;
  endTimestamp: string | null;
  startPriceUsd: string | null;
  endPriceUsd: string | null;
  returnPct: CalculationResult;
  volumeChangePct: CalculationResult;
  volumeRatio: CalculationResult;
  marketCapChangePct: CalculationResult;
  volumeZScore: CalculationResult;
  observationCount: number;
  missingCount: number;
}

export interface ComparisonReport {
  currency: "USD";
  periodDays: number;
  periodStart: string;
  periodEnd: string;
  assets: AssetIdentity[];
  metrics: AssetComparisonMetricRow[];
  relativePerformance: Array<{
    assetASymbol: string;
    assetBSymbol: string;
    result: CalculationResult;
  }>;
  normalizedSeries: ComparisonSeriesPoint[];
  limitations: string[];
  evidence: Array<{
    id: string;
    endpoint: string;
    assetCmcId: number | null;
    retrievedAt: string;
    sourceTimestamp: string | null;
    dataMode: DataMode;
  }>;
  dataMode: DataMode;
  generatedAt: string;
}

export interface ResearchReportResponse {
  researchId: string;
  status: ResearchJobStage;
  question: string;
  dataMode: DataMode;
  model: string | null;
  scope: {
    currency: "USD";
    periodDays: number | null;
    periodStart: string | null;
    periodEnd: string | null;
    assets: Array<{ cmcId: number; symbol: string; name: string }>;
  };
  executiveSummary: string | null;
  findings: ResearchFindingOutput[];
  calculations: CalculationResult[];
  evidence: EvidenceRecordDTO[];
  comparison?: ComparisonReport | null;
  methodology: string | null;
  limitations: string[];
  nextQuestion: string | null;
  stageHistory: StageTransition[];
  usage: {
    cmcCalls: number;
    geminiToolCalls: number;
  };
  generatedAt: string;
}
