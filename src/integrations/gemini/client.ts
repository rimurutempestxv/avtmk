import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { getServerEnv } from "@/src/config/env";
import { prisma } from "@/src/db/prisma";
import {
  APPROVED_GEMINI_TOOL_SET,
  VERITY_SYSTEM_INSTRUCTION,
  type ApprovedGeminiToolName,
} from "@/src/integrations/gemini/tools";
import { logger } from "@/src/shared/logger";
import type {
  CalculationResult,
  EvidenceRecordDTO,
  ResearchFindingOutput,
} from "@/src/shared/types";

export interface GeminiToolExecutor {
  (
    toolName: ApprovedGeminiToolName,
    args: Record<string, unknown>
  ): Promise<unknown>;
}

const geminiSynthesisSchema = z.object({
  executiveSummary: z.string().min(1),
  findings: z
    .array(
      z.object({
        id: z.string(),
        statement: z.string(),
        classification: z.enum([
          "VERIFIED",
          "REPORTED",
          "ESTIMATED",
          "UNAVAILABLE",
          "RISK_SIGNAL",
        ]),
        calculationId: z.string().optional(),
        evidenceIds: z.array(z.string()),
        limitations: z.string().optional(),
      })
    )
    .default([]),
  methodology: z.string().default(""),
  limitations: z.array(z.string()).default([]),
  nextQuestion: z.string().optional(),
});

export type GeminiSynthesisOutput = z.infer<typeof geminiSynthesisSchema>;

export function isGeminiConfigured(): boolean {
  const env = getServerEnv();
  return Boolean(env.GEMINI_API_KEY && env.GEMINI_API_KEY.trim().length > 0);
}

async function logGeminiUsage(params: {
  endpoint: string;
  durationMs: number;
  tokensUsed?: number | null;
  researchJobId?: string;
  errorCode?: string;
}): Promise<void> {
  const env = getServerEnv();
  if (!env.DATABASE_URL) return;

  try {
    await prisma.apiUsageLog.create({
      data: {
        provider: "GEMINI",
        endpoint: params.endpoint,
        statusCode: params.errorCode ? 500 : 200,
        durationMs: params.durationMs,
        tokensUsed: params.tokensUsed ?? null,
        researchJobId: params.researchJobId ?? null,
        errorCode: params.errorCode ?? null,
      },
    });
  } catch (err) {
    logger.warn("Failed to log Gemini usage", {
      reason: err instanceof Error ? err.message : "unknown",
    });
  }
}

const TOOL_DECLARATIONS = [
  {
    type: "function" as const,
    name: "search_assets",
    description:
      "Resolve user-supplied crypto asset names or ticker symbols to candidate CoinMarketCap IDs.",
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Asset name, slug, or ticker symbol (e.g. Bitcoin, BTC).",
        },
      },
      required: ["query"],
    },
  },
  {
    type: "function" as const,
    name: "get_asset_quote",
    description:
      "Retrieve the latest USD quote, market cap, volume, and short-term percent changes for a validated numeric CMC ID.",
    parameters: {
      type: "object",
      properties: {
        cmcId: {
          type: "integer",
          description: "Validated CoinMarketCap numeric asset ID.",
        },
      },
      required: ["cmcId"],
    },
  },
  {
    type: "function" as const,
    name: "get_historical_quotes",
    description:
      "Retrieve bounded daily historical USD price, volume, and market cap observations for a validated CMC ID.",
    parameters: {
      type: "object",
      properties: {
        cmcId: { type: "integer" },
        days: {
          type: "integer",
          description: "Lookback period in days (2 to 365).",
        },
      },
      required: ["cmcId", "days"],
    },
  },
  {
    type: "function" as const,
    name: "get_global_market",
    description:
      "Retrieve global cryptocurrency market cap, 24h volume, BTC dominance, and ETH dominance.",
    parameters: {
      type: "object",
      properties: {},
    },
  },
  {
    type: "function" as const,
    name: "compare_assets",
    description:
      "Run a deterministic multi-asset comparison over an aligned historical window (2 to 5 CMC IDs).",
    parameters: {
      type: "object",
      properties: {
        cmcIds: {
          type: "array",
          items: { type: "integer" },
          description: "2 to 5 validated CoinMarketCap numeric IDs.",
        },
        periodDays: {
          type: "integer",
          description: "Comparison window in days (2 to 365).",
        },
      },
      required: ["cmcIds", "periodDays"],
    },
  },
  {
    type: "function" as const,
    name: "calculate_performance",
    description:
      "Compute deterministic percentage return, market-cap change, and volume metrics for a single validated CMC ID over a bounded period.",
    parameters: {
      type: "object",
      properties: {
        cmcId: { type: "integer" },
        periodDays: { type: "integer" },
      },
      required: ["cmcId", "periodDays"],
    },
  },
  {
    type: "function" as const,
    name: "analyze_volume",
    description:
      "Compute deterministic volume change, volume ratio, and z-score for a validated CMC ID over a lookback period.",
    parameters: {
      type: "object",
      properties: {
        cmcId: { type: "integer" },
        periodDays: { type: "integer" },
      },
      required: ["cmcId", "periodDays"],
    },
  },
  {
    type: "function" as const,
    name: "get_vera_intelligence",
    description:
      "Run VERA (Verity Engine for Regime & Anomaly Analytics) across the top 100 CoinMarketCap assets to score sector capital rotation across 7 factors, distinguish broad sector strength from narrow single-coin pumps, and detect unusual accumulation-like volume/price divergences, sector outperformers, abnormal MC/volume turnover z-scores, weakening market conditions, and highest-evidence opportunities.",
    parameters: {
      type: "object",
      properties: {},
    },
  },
];

/**
 * Runs bounded Gemini tool-calling via the current Interactions API (`ai.interactions.create`).
 * Returns the number of tool calls executed and model used.
 */
export async function runGeminiToolLoop(params: {
  question: string;
  researchJobId: string;
  executeTool: GeminiToolExecutor;
}): Promise<{
  usedGemini: boolean;
  model: string;
  toolCallCount: number;
  notes: string[];
}> {
  const env = getServerEnv();
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      usedGemini: false,
      model: "verity-deterministic-planner",
      toolCallCount: 0,
      notes: [
        "GEMINI_API_KEY is not configured; executed deterministic backend tool planner.",
      ],
    };
  }

  const ai = new GoogleGenAI({ apiKey });
  const model = env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const maxToolCalls = env.MAX_GEMINI_TOOL_CALLS;
  const maxRounds = 2;

  let toolCallCount = 0;
  let previousInteractionId: string | undefined;
  const notes: string[] = [];

  try {
    let interaction = await (async () => {
      const start = Date.now();
      const res = await ai.interactions.create({
        model,
        system_instruction: VERITY_SYSTEM_INSTRUCTION,
        input: `Plan and call the minimum necessary approved tools in parallel to gather verified market data for this user question. Do not write the final report yet.\n\nUser question: ${params.question}`,
        tools: TOOL_DECLARATIONS,
      });
      void logGeminiUsage({
        endpoint: "interactions.create:plan",
        durationMs: Date.now() - start,
        tokensUsed: res.usage?.total_tokens ?? null,
        researchJobId: params.researchJobId,
      });
      return res;
    })();

    previousInteractionId = interaction.id;

    for (let round = 0; round < maxRounds; round++) {
      const calls = (interaction.steps ?? []).filter(
        (step): step is Extract<typeof step, { type: "function_call" }> =>
          step.type === "function_call"
      );

      if (calls.length === 0) {
        break;
      }

      const eligibleCalls = calls.slice(0, Math.max(0, maxToolCalls - toolCallCount));
      if (eligibleCalls.length < calls.length) {
        notes.push(
          `Stopped further tool execution after reaching MAX_GEMINI_TOOL_CALLS (${maxToolCalls}).`
        );
      }

      const functionResults = await Promise.all(
        eligibleCalls.map(async (call) => {
          if (!APPROVED_GEMINI_TOOL_SET.has(call.name)) {
            notes.push(`Blocked unapproved tool request: ${call.name}`);
            return {
              type: "function_result" as const,
              name: call.name,
              call_id: call.id,
              result: JSON.stringify({ error: "Tool not allowlisted." }),
            };
          }

          toolCallCount += 1;
          try {
            const rawArgs =
              call.arguments && typeof call.arguments === "object"
                ? (call.arguments as Record<string, unknown>)
                : {};
            const toolOutput = await params.executeTool(
              call.name as ApprovedGeminiToolName,
              rawArgs
            );
            return {
              type: "function_result" as const,
              name: call.name,
              call_id: call.id,
              result: JSON.stringify(toolOutput),
            };
          } catch (err) {
            return {
              type: "function_result" as const,
              name: call.name,
              call_id: call.id,
              result: JSON.stringify({
                error:
                  err instanceof Error ? err.message : "Tool execution failed.",
              }),
            };
          }
        })
      );

      if (functionResults.length === 0) break;

      // Skip an extra LLM round on the last iteration since synthesis handles final prose
      if (round === maxRounds - 1) break;

      const start = Date.now();
      interaction = await ai.interactions.create({
        model,
        system_instruction: VERITY_SYSTEM_INSTRUCTION,
        previous_interaction_id: previousInteractionId,
        tools: TOOL_DECLARATIONS,
        input: functionResults,
      });
      previousInteractionId = interaction.id;

      void logGeminiUsage({
        endpoint: `interactions.create:round_${round + 1}`,
        durationMs: Date.now() - start,
        tokensUsed: interaction.usage?.total_tokens ?? null,
        researchJobId: params.researchJobId,
      });
    }

    return {
      usedGemini: true,
      model,
      toolCallCount,
      notes,
    };
  } catch (err) {
    logger.warn("Gemini tool loop fell back to deterministic planner", {
      researchJobId: params.researchJobId,
      reason: err instanceof Error ? err.message : "unknown",
    });
    await logGeminiUsage({
      endpoint: "interactions.create:plan",
      durationMs: 0,
      researchJobId: params.researchJobId,
      errorCode: "GEMINI_UNAVAILABLE",
    });
    return {
      usedGemini: false,
      model: "verity-deterministic-planner",
      toolCallCount,
      notes: [
        "Gemini tool planning encountered an error; completed retrieval via deterministic backend planner.",
      ],
    };
  }
}

/**
 * Generates a structured, evidence-grounded explanation using Gemini Interactions API.
 * Gemini ONLY receives validated backend calculations and evidence IDs, and never invents numbers.
 */
export async function synthesizeGroundedReportWithGemini(params: {
  question: string;
  researchJobId: string;
  evidence: EvidenceRecordDTO[];
  calculations: CalculationResult[];
  baselineFindings: ResearchFindingOutput[];
  limitations: string[];
}): Promise<{
  output: GeminiSynthesisOutput | null;
  model: string;
  usedGemini: boolean;
}> {
  const env = getServerEnv();
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      output: null,
      model: "verity-deterministic-synthesizer",
      usedGemini: false,
    };
  }

  const ai = new GoogleGenAI({ apiKey });
  const model = env.GEMINI_MODEL || "gemini-4-hydrogen";
  const start = Date.now();

  const compactContext = {
    question: params.question,
    allowedEvidenceIds: params.evidence.map((e) => ({
      id: e.id,
      endpoint: e.endpoint,
      assetCmcId: e.assetCmcId,
      sourceTimestamp: e.sourceTimestamp,
      retrievedAt: e.retrievedAt,
      dataMode: e.dataMode,
    })),
    authoritativeCalculations: params.calculations.map((c) => ({
      id: c.id,
      metric: c.metric,
      assetSymbol: c.assetSymbol,
      value: c.value,
      unit: c.unit,
      formula: c.formula,
      periodStart: c.periodStart,
      periodEnd: c.periodEnd,
      status: c.status,
      evidenceIds: c.evidenceIds,
      limitation: c.limitation,
    })),
    baselineFindings: params.baselineFindings,
    knownLimitations: params.limitations,
  };

  try {
    const response = await ai.interactions.create({
      model,
      system_instruction: VERITY_SYSTEM_INSTRUCTION,
      input: `Write a concise, strictly evidence-backed research report JSON from ONLY the authoritative backend calculations and evidence records below. Do NOT recalculate numbers, do NOT invent IDs, and do NOT make unsupported causal or manipulation claims.\n\nContext JSON:\n${JSON.stringify(compactContext)}`,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            executiveSummary: { type: "string" },
            findings: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  id: { type: "string" },
                  statement: { type: "string" },
                  classification: {
                    type: "string",
                    enum: [
                      "VERIFIED",
                      "REPORTED",
                      "ESTIMATED",
                      "UNAVAILABLE",
                      "RISK_SIGNAL",
                    ],
                  },
                  calculationId: { type: "string" },
                  evidenceIds: {
                    type: "array",
                    items: { type: "string" },
                  },
                  limitations: { type: "string" },
                },
                required: ["id", "statement", "classification", "evidenceIds"],
              },
            },
            methodology: { type: "string" },
            limitations: {
              type: "array",
              items: { type: "string" },
            },
            nextQuestion: { type: "string" },
          },
          required: ["executiveSummary", "findings", "methodology", "limitations"],
        },
      },
    });

    void logGeminiUsage({
      endpoint: "interactions.create:synthesize",
      durationMs: Date.now() - start,
      tokensUsed: response.usage?.total_tokens ?? null,
      researchJobId: params.researchJobId,
    });

    const rawText = response.output_text?.trim();
    if (!rawText) {
      return { output: null, model, usedGemini: false };
    }

    const parsedJson = JSON.parse(rawText);
    const validated = geminiSynthesisSchema.safeParse(parsedJson);
    if (!validated.success) {
      logger.warn("Gemini structured synthesis failed Zod validation", {
        researchJobId: params.researchJobId,
        issues: validated.error.issues.slice(0, 3),
      });
      return { output: null, model, usedGemini: false };
    }

    return {
      output: validated.data,
      model,
      usedGemini: true,
    };
  } catch (err) {
    logger.warn("Gemini synthesis failed; using deterministic report fallback", {
      researchJobId: params.researchJobId,
      reason: err instanceof Error ? err.message : "unknown",
    });
    await logGeminiUsage({
      endpoint: "interactions.create:synthesize",
      durationMs: Date.now() - start,
      researchJobId: params.researchJobId,
      errorCode: "GEMINI_UNAVAILABLE",
    });
    return { output: null, model, usedGemini: false };
  }
}
