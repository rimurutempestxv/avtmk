import { NextResponse } from "next/server";
import { getServerEnv } from "@/src/config/env";
import { toErrorResponse } from "@/src/shared/errors";

export async function GET() {
  try {
    const env = getServerEnv();

    return NextResponse.json({
      success: true,
      data: {
        service: "verity-markets",
        project: "AVT",
        status: "ok",
        timestamp: new Date().toISOString(),
        configured: {
          database: Boolean(env.DATABASE_URL),
          coinmarketcap: Boolean(env.CMC_API_KEY),
          gemini: Boolean(env.GEMINI_API_KEY),
          telegram: Boolean(env.TELEGRAM_BOT_TOKEN),
        },
        limits: {
          maxResearchAssets: env.MAX_RESEARCH_ASSETS,
          maxResearchPeriodDays: env.MAX_RESEARCH_PERIOD_DAYS,
          maxGeminiToolCalls: env.MAX_GEMINI_TOOL_CALLS,
          maxCmcCallsPerResearch: env.MAX_CMC_CALLS_PER_RESEARCH,
        },
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
