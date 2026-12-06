import { NextResponse } from "next/server";
import { z } from "zod";
import {
  addToUserWatchlist,
  getUserWatchlist,
  removeFromUserWatchlist,
} from "@/src/modules/alerts/service";
import { getSessionFromRequest } from "@/src/modules/auth/service";
import { AppError, toErrorResponse } from "@/src/shared/errors";

const watchlistMutationSchema = z.object({
  cmcId: z.number().int().positive(),
});

export async function GET(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    const watchlist = await getUserWatchlist(session?.userId);
    return NextResponse.json({ success: true, data: watchlist });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    const body = await request.json().catch(() => null);
    const parsed = watchlistMutationSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError({
        code: "VALIDATION_ERROR",
        message: "Provide a valid positive integer cmcId.",
      });
    }
    const watchlist = await addToUserWatchlist({
      cmcId: parsed.data.cmcId,
      userId: session?.userId,
    });
    return NextResponse.json({ success: true, data: watchlist }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    const { searchParams } = new URL(request.url);
    const cmcId = Number(searchParams.get("cmcId"));
    if (!Number.isInteger(cmcId) || cmcId <= 0) {
      throw new AppError({
        code: "VALIDATION_ERROR",
        message: "Query parameter cmcId must be a positive integer.",
      });
    }
    const watchlist = await removeFromUserWatchlist({
      cmcId,
      userId: session?.userId,
    });
    return NextResponse.json({ success: true, data: watchlist });
  } catch (err) {
    return toErrorResponse(err);
  }
}
