import { NextResponse } from "next/server";
import { z } from "zod";
import {
  addToUserWatchlist,
  getUserWatchlist,
  removeFromUserWatchlist,
} from "@/src/modules/alerts/service";
import {
  GUEST_COOKIE_NAME,
  getSessionFromRequest,
  resolveGuestIdentity,
} from "@/src/modules/auth/service";
import { AppError, toErrorResponse } from "@/src/shared/errors";

const watchlistMutationSchema = z.object({
  cmcId: z.number().int().positive(),
});

function resolveOwnerScope(request: Request) {
  const session = getSessionFromRequest(request);
  if (session) {
    return { ownerId: session.userId, guestCookie: null as string | null };
  }
  const guest = resolveGuestIdentity(request);
  return {
    ownerId: `guest_${guest.cookieValue}`,
    guestCookie: guest.isNewCookie ? guest.cookieValue : null,
  };
}

function attachGuestCookieIfNeeded(
  response: NextResponse,
  guestCookie: string | null
) {
  if (!guestCookie) return response;
  response.cookies.set(GUEST_COOKIE_NAME, guestCookie, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 30 * 24 * 60 * 60,
  });
  return response;
}

export async function GET(request: Request) {
  try {
    const { ownerId, guestCookie } = resolveOwnerScope(request);
    const watchlist = await getUserWatchlist(ownerId);
    return attachGuestCookieIfNeeded(
      NextResponse.json({ success: true, data: watchlist }),
      guestCookie
    );
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const { ownerId, guestCookie } = resolveOwnerScope(request);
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
      userId: ownerId,
    });
    return attachGuestCookieIfNeeded(
      NextResponse.json({ success: true, data: watchlist }, { status: 201 }),
      guestCookie
    );
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const { ownerId, guestCookie } = resolveOwnerScope(request);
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
      userId: ownerId,
    });
    return attachGuestCookieIfNeeded(
      NextResponse.json({ success: true, data: watchlist }),
      guestCookie
    );
  } catch (err) {
    return toErrorResponse(err);
  }
}
