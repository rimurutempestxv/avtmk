import { NextResponse } from "next/server";
import { z } from "zod";
import { runResearchJob } from "@/src/modules/research/orchestrator";
import { listRecentResearchReports } from "@/src/modules/research/store";
import { AppError, toErrorResponse } from "@/src/shared/errors";
import { clientIpFromRequest, enforceRateLimit } from "@/src/shared/rate-limit";

export const maxDuration = 60;

const createResearchSchema = z.object({
  question: z.string().min(3).max(600),
  assetCmcIds: z.array(z.number().int().positive()).max(5).optional(),
  periodDays: z.number().int().min(2).max(365).optional(),
  idempotencyKey: z.string().min(4).max(120).optional(),
});

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = Math.min(Math.max(Number(searchParams.get("limit") ?? 15), 1), 50);
    const reports = await listRecentResearchReports(limit);
    return NextResponse.json({ success: true, data: { reports } });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    enforceRateLimit({
      key: `research:create:${clientIpFromRequest(request)}`,
      maxRequests: 20,
      windowMs: 60_000,
    });

    const body = await request.json().catch(() => null);
    const parsed = createResearchSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError({
        code: "VALIDATION_ERROR",
        message: "Invalid research request payload.",
        details: { issues: parsed.error.issues },
      });
    }

    const report = await runResearchJob({
      question: parsed.data.question,
      assetCmcIds: parsed.data.assetCmcIds,
      periodDays: parsed.data.periodDays,
      idempotencyKey:
        parsed.data.idempotencyKey ??
        request.headers.get("x-idempotency-key") ??
        undefined,
    });

    return NextResponse.json({ success: true, data: report }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
