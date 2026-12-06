import { NextResponse } from "next/server";
import { z } from "zod";
import {
  FREE_GUEST_QUERY_LIMIT,
  GUEST_COOKIE_NAME,
  getGuestQueryCount,
  getSessionFromRequest,
  incrementGuestQueryCount,
  resolveGuestIdentity,
} from "@/src/modules/auth/service";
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

    const session = getSessionFromRequest(request);
    let guestIdentity: ReturnType<typeof resolveGuestIdentity> | null = null;

    if (!session) {
      guestIdentity = resolveGuestIdentity(request);
      const used = await getGuestQueryCount(guestIdentity.guestKey);
      if (used >= FREE_GUEST_QUERY_LIMIT) {
        throw new AppError({
          code: "GUEST_LIMIT_REACHED",
          message: `You have used all ${FREE_GUEST_QUERY_LIMIT} free guest trial queries. Connect an EVM or Solana wallet to keep asking AVT.`,
          retryable: false,
          details: {
            used,
            limit: FREE_GUEST_QUERY_LIMIT,
            remaining: 0,
            loginPath: "/login",
          },
        });
      }
    }

    const report = await runResearchJob({
      question: parsed.data.question,
      assetCmcIds: parsed.data.assetCmcIds,
      periodDays: parsed.data.periodDays,
      idempotencyKey:
        parsed.data.idempotencyKey ??
        request.headers.get("x-idempotency-key") ??
        undefined,
      userId: session?.userId ?? null,
    });

    let guestQuota = {
      used: 0,
      limit: FREE_GUEST_QUERY_LIMIT,
      remaining: FREE_GUEST_QUERY_LIMIT,
    };

    if (!session && guestIdentity) {
      const updatedCount = await incrementGuestQueryCount(guestIdentity.guestKey);
      guestQuota = {
        used: updatedCount,
        limit: FREE_GUEST_QUERY_LIMIT,
        remaining: Math.max(0, FREE_GUEST_QUERY_LIMIT - updatedCount),
      };
    }

    const response = NextResponse.json(
      {
        success: true,
        data: report,
        quota: {
          authenticated: Boolean(session),
          ...guestQuota,
        },
      },
      { status: 201 }
    );

    if (!session && guestIdentity?.isNewCookie) {
      response.cookies.set(GUEST_COOKIE_NAME, guestIdentity.cookieValue, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 30 * 24 * 60 * 60,
      });
    }

    return response;
  } catch (err) {
    return toErrorResponse(err);
  }
}
